import type { FloaterSpec } from './floaters'
import { FloaterStore, spawnFloater, stepFloaters } from './floaters'
import type { Area } from './launch'
import { launch, samplePlace } from './launch'
import { clamp } from './math'
import { PieceStore, stepPieces } from './pieces'
import type { Rng } from './random'
import { RibbonStore, stepRibbons } from './ribbons'
import type { SparkKind } from './sparks'
import { SparkStore, scatter, source, stepSparks } from './sparks'
import type { SpawnSpec } from './spawn'
import { spawnPiece, spawnRibbon } from './spawn'
import type { Handle } from '../types'

/** Darkness the backdrop gains or loses per second as it follows what the effects ask for. */
const DUSK_RATE = 1.6

/**
 * One running effect: everything launched by a single `play()` call. It is
 * finished once it can launch nothing more and its last piece is gone.
 */
export interface Effect extends Handle {
  readonly slot: number
  /** Pieces, streamers, sparks and floaters still in the air. */
  alive: number
  /** Timers and emitters that may still launch something. */
  pending: number
  /** How dark, `0..1`, it wants the page behind the stage while it lasts. */
  dim: number
  /** False while the effect is being set up, so it cannot finish half-built. */
  sealed: boolean
  stopped: boolean
  finish(): void
}

/** Calls `launch` at a steady rate for a while. */
interface Emitter {
  effect: Effect
  rate: number
  remaining: number
  debt: number
  launch: () => void
}

interface Task {
  effect: Effect
  at: number
  run: () => void
}

/** The most of each thing a stage holds at once. */
export interface Capacity {
  maxPieces: number
  maxRibbons: number
  maxSparks: number
  maxFloaters: number
}

export interface SceneOptions extends Capacity {
  rng: Rng
}

/** The simulation: pools, effects and the clock. Knows nothing about the DOM or drawing. */
export class Scene {
  readonly pieces: PieceStore
  readonly ribbons: RibbonStore
  readonly sparks: SparkStore
  readonly floaters: FloaterStore
  readonly rng: Rng
  width = 0
  height = 0
  time = 0
  /** How dark the backdrop is right now, `0..1`. It eases towards the darkest wish of any effect. */
  dusk = 0

  private readonly effects: (Effect | undefined)[] = []
  private readonly freeSlots: number[] = []
  private emitters: Emitter[] = []
  private tasks: Task[] = []
  private readonly onBirth = (slot: number, count: number): void => {
    const effect = this.effects[slot]
    if (effect) effect.alive += count
  }
  private readonly onDeath = (slot: number): void => {
    const effect = this.effects[slot]
    if (!effect) return
    effect.alive--
    this.settle(effect)
  }

  constructor(options: SceneOptions) {
    this.pieces = new PieceStore(options.maxPieces)
    this.ribbons = new RibbonStore(options.maxRibbons)
    this.sparks = new SparkStore(options.maxSparks)
    this.floaters = new FloaterStore(options.maxFloaters)
    this.rng = options.rng
  }

  /** True when nothing is in the air, nothing is waiting to launch and the backdrop is clear. */
  get idle(): boolean {
    return (
      this.pieces.count === 0 &&
      this.ribbons.count === 0 &&
      this.sparks.count === 0 &&
      this.floaters.count === 0 &&
      this.emitters.length === 0 &&
      this.tasks.length === 0 &&
      this.dusk === 0
    )
  }

  /** Opens an effect. Call `seal` once it has been set up. */
  begin(): Effect {
    let resolve!: () => void
    const done = new Promise<void>((settle) => (resolve = settle))
    const slot = this.freeSlots.pop() ?? this.effects.length
    const effect: Effect = {
      slot,
      alive: 0,
      pending: 0,
      dim: 0,
      sealed: false,
      stopped: false,
      done,
      finish: resolve,
      stop: () => this.stop(effect),
    }
    this.effects[slot] = effect
    return effect
  }

  seal(effect: Effect): void {
    effect.sealed = true
    this.settle(effect)
  }

  /** Launches `count` pieces and `ribbons` streamers at once. */
  burst(effect: Effect, spec: SpawnSpec, count: number, ribbons: number): void {
    if (effect.stopped) return
    for (let i = 0; i < count; i++) this.addPiece(effect, spec)
    for (let i = 0; i < ribbons; i++) this.addRibbon(effect, spec)
  }

  /** Launches a steady stream of pieces and streamers for `duration` seconds. */
  emit(effect: Effect, spec: SpawnSpec, rate: number, ribbonRate: number, duration: number): void {
    this.stream(effect, rate, duration, () => this.addPiece(effect, spec))
    this.stream(effect, ribbonRate, duration, () => this.addRibbon(effect, spec))
  }

  /** Launches `count` sparks from `area` at once, then `rate` a second for `duration` seconds. */
  spark(effect: Effect, kind: SparkKind, area: Area, count: number, rate: number, duration: number): void {
    if (effect.stopped) return
    const place = (): void => {
      samplePlace(area, this.rng, this)
      source.x = launch.x
      source.y = launch.y
      source.z = launch.z
    }
    const fire = (sparks: number): void => {
      // These have no parent to take a heading from.
      source.vx = source.vy = source.vz = 0
      effect.alive += scatter(this.sparks, kind, sparks, this.rng, effect.slot, place)
    }
    fire(count)
    this.stream(effect, rate, duration, () => fire(1))
  }

  /** Releases `count` floaters at once, then `rate` a second for `duration` seconds. */
  float(effect: Effect, spec: FloaterSpec, count: number, rate: number, duration: number): void {
    if (effect.stopped) return
    const add = (): void => {
      if (spawnFloater(this.floaters, spec, this.rng, this, effect.slot)) effect.alive++
    }
    for (let i = 0; i < count; i++) add()
    this.stream(effect, rate, duration, add)
  }

  /** Asks for the page behind the stage to be at least `amount` dark, `0..1`, while the effect lasts. */
  darken(effect: Effect, amount: number): void {
    if (effect.stopped) return
    effect.dim = Math.max(effect.dim, clamp(amount, 0, 1))
  }

  /** Runs `run` once `delay` seconds of scene time have passed. */
  after(effect: Effect, delay: number, run: () => void): void {
    if (effect.stopped) return
    effect.pending++
    this.tasks.push({ effect, at: this.time + Math.max(delay, 0), run })
  }

  /** Advances the simulation by `dt` seconds. */
  step(dt: number): void {
    // No time, no change. It is not just a shortcut: streamers derive their
    // velocity from how far they moved, which has no answer over zero seconds.
    if (dt <= 0) return
    this.time += dt
    this.runTasks()
    this.runEmitters(dt)
    stepPieces(this.pieces, dt, this.time, this, this.rng, this.onDeath)
    stepRibbons(this.ribbons, dt, this.time, this, this.onDeath)
    stepSparks(this.sparks, dt, this.time, this, this.rng, this.onBirth, this.onDeath)
    stepFloaters(this.floaters, dt, this.time, this, this.onDeath)
    this.fall(dt)
  }

  /** Removes everything and finishes every effect. */
  clear(): void {
    this.pieces.clear()
    this.ribbons.clear()
    this.sparks.clear()
    this.floaters.clear()
    this.emitters = []
    this.tasks = []
    this.dusk = 0
    for (const effect of this.effects) {
      if (!effect) continue
      effect.stopped = true
      this.release(effect)
    }
  }

  private stop(effect: Effect): void {
    if (effect.stopped) return
    effect.stopped = true
    effect.pending = 0
    this.emitters = this.emitters.filter((emitter) => emitter.effect !== effect)
    this.tasks = this.tasks.filter((task) => task.effect !== effect)
    this.settle(effect)
  }

  private settle(effect: Effect): void {
    if (effect.sealed && effect.alive === 0 && effect.pending === 0) this.release(effect)
  }

  private release(effect: Effect): void {
    if (this.effects[effect.slot] !== effect) return
    this.effects[effect.slot] = undefined
    this.freeSlots.push(effect.slot)
    effect.finish()
  }

  /** Calls `launch` `rate` times a second for `duration` seconds. */
  private stream(effect: Effect, rate: number, duration: number, launch: () => void): void {
    if (effect.stopped || duration <= 0 || !(rate > 0)) return
    effect.pending++
    this.emitters.push({ effect, rate, remaining: duration, debt: 0, launch })
  }

  private addPiece(effect: Effect, spec: SpawnSpec): void {
    if (spawnPiece(this.pieces, spec, this.rng, this, effect.slot)) effect.alive++
  }

  private addRibbon(effect: Effect, spec: SpawnSpec): void {
    if (spawnRibbon(this.ribbons, spec, this.rng, this, effect.slot)) effect.alive++
  }

  private runTasks(): void {
    if (this.tasks.length === 0) return
    const due = this.tasks.filter((task) => task.at <= this.time).sort((a, b) => a.at - b.at)
    for (const task of due) {
      // Each task leaves the queue only as its turn comes. One that stops an
      // effect removes that effect's later tasks, and one that throws leaves
      // the rest waiting for the next step instead of losing them.
      const index = this.tasks.indexOf(task)
      if (index < 0) continue
      this.tasks.splice(index, 1)
      try {
        task.run()
      } finally {
        // Stopping the effect, which the task itself may have done, already cleared its count.
        if (!task.effect.stopped) {
          task.effect.pending--
          this.settle(task.effect)
        }
      }
    }
  }

  private runEmitters(dt: number): void {
    if (this.emitters.length === 0) return
    for (const emitter of this.emitters) {
      emitter.debt += emitter.rate * Math.min(dt, emitter.remaining)
      emitter.remaining -= dt
      for (; emitter.debt >= 1; emitter.debt--) emitter.launch()
    }
    const spent = this.emitters.filter((emitter) => emitter.remaining <= 0)
    if (spent.length === 0) return
    this.emitters = this.emitters.filter((emitter) => emitter.remaining > 0)
    for (const { effect } of spent) {
      effect.pending--
      this.settle(effect)
    }
  }

  /** Lets dusk fall, or lift, towards the darkest that any effect still running asks for. */
  private fall(dt: number): void {
    let wish = 0
    for (const effect of this.effects) {
      if (effect && effect.dim > wish) wish = effect.dim
    }
    const change = DUSK_RATE * dt
    this.dusk += clamp(wish - this.dusk, -change, change)
  }
}

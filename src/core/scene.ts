import { PieceStore, stepPieces } from './pieces'
import type { Rng } from './random'
import { RibbonStore, stepRibbons } from './ribbons'
import type { SpawnSpec } from './spawn'
import { spawnPiece, spawnRibbon } from './spawn'
import type { Handle } from '../types'

/**
 * One running effect: everything launched by a single `play()` call. It is
 * finished once it can launch nothing more and its last piece is gone.
 */
export interface Effect extends Handle {
  readonly slot: number
  /** Pieces and streamers still in the air. */
  alive: number
  /** Timers and emitters that may still launch something. */
  pending: number
  /** False while the effect is being set up, so it cannot finish half-built. */
  sealed: boolean
  stopped: boolean
  finish(): void
}

interface Emitter {
  effect: Effect
  spec: SpawnSpec
  rate: number
  ribbonRate: number
  remaining: number
  pieceDebt: number
  ribbonDebt: number
}

interface Task {
  effect: Effect
  at: number
  run: () => void
}

export interface SceneOptions {
  maxPieces: number
  maxRibbons: number
  rng: Rng
}

/** The simulation: pools, effects and the clock. Knows nothing about the DOM or drawing. */
export class Scene {
  readonly pieces: PieceStore
  readonly ribbons: RibbonStore
  readonly rng: Rng
  width = 0
  height = 0
  time = 0

  private readonly effects: (Effect | undefined)[] = []
  private readonly freeSlots: number[] = []
  private emitters: Emitter[] = []
  private tasks: Task[] = []
  private readonly onDeath = (slot: number): void => {
    const effect = this.effects[slot]
    if (!effect) return
    effect.alive--
    this.settle(effect)
  }

  constructor(options: SceneOptions) {
    this.pieces = new PieceStore(options.maxPieces)
    this.ribbons = new RibbonStore(options.maxRibbons)
    this.rng = options.rng
  }

  /** True when nothing is in the air and nothing is waiting to launch. */
  get idle(): boolean {
    return (
      this.pieces.count === 0 &&
      this.ribbons.count === 0 &&
      this.emitters.length === 0 &&
      this.tasks.length === 0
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

  /** Launches a steady stream for `duration` seconds. */
  emit(effect: Effect, spec: SpawnSpec, rate: number, ribbonRate: number, duration: number): void {
    if (effect.stopped || duration <= 0) return
    effect.pending++
    this.emitters.push({ effect, spec, rate, ribbonRate, remaining: duration, pieceDebt: 0, ribbonDebt: 0 })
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
  }

  /** Removes everything and finishes every effect. */
  clear(): void {
    this.pieces.clear()
    this.ribbons.clear()
    this.emitters = []
    this.tasks = []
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
      const active = Math.min(dt, emitter.remaining)
      emitter.remaining -= dt
      emitter.pieceDebt += emitter.rate * active
      emitter.ribbonDebt += emitter.ribbonRate * active
      for (; emitter.pieceDebt >= 1; emitter.pieceDebt--) this.addPiece(emitter.effect, emitter.spec)
      for (; emitter.ribbonDebt >= 1; emitter.ribbonDebt--) this.addRibbon(emitter.effect, emitter.spec)
    }
    const spent = this.emitters.filter((emitter) => emitter.remaining <= 0)
    if (spent.length === 0) return
    this.emitters = this.emitters.filter((emitter) => emitter.remaining > 0)
    for (const { effect } of spent) {
      effect.pending--
      this.settle(effect)
    }
  }
}

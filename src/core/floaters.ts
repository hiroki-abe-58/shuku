import { air, sampleAir } from './air'
import { CAMERA_DISTANCE, FAR_LIMIT, NEAR_FADE, NEAR_LIMIT } from './camera'
import type { Rgb } from './color'
import type { Launch, Viewport } from './launch'
import { launch, sampleLaunch } from './launch'
import type { Range } from './math'
import { clamp, smoothstep } from './math'
import type { Rng } from './random'
import { between, pick } from './random'
import type { Shape } from '../shapes/registry'
import type { FloaterKind } from '../types'

// Layout of one floater inside FloaterStore.data.
export const PX = 0
export const PY = 1
export const PZ = 2
export const VX = 3
export const VY = 4
export const VZ = 5
/** Half its width in px. */
export const RADIUS = 6
/** Height relative to width; only a shape is anything but 1. */
export const ASPECT = 7
/** Index into {@link FLOATER_LOOKS}. */
export const LOOK = 8
/** The tile a shape is drawn from, and whether it takes the floater's colour. */
export const SHAPE = 9
export const TINT = 10
export const RED = 11
export const GREEN = 12
export const BLUE = 13
export const SEED = 14
export const AGE = 15
export const LIFE = 16
export const EFFECT = 17
/** Speed in px/s at which it rises through still air. */
export const RISE = 18
export const WIND = 19
export const TURBULENCE = 20
/** Peak speed in px/s of its own weaving from side to side. */
export const SWAY = 21
/** How far it leans, in radians clockwise as seen on screen. Recomputed every step. */
export const TILT = 22
/** Opacity, recomputed every step from age and depth. */
export const ALPHA = 23
/** How far through its exit it is, `0..1`: a bubble popping, the others fading. Recomputed every step. */
export const EXIT = 24
export const FLOATER_STRIDE = 25

/** Look ids, as the renderers receive them, are indices into this list. */
export const FLOATER_LOOKS: readonly FloaterKind[] = ['balloon', 'bubble', 'lantern', 'shape']
export const SHAPE_LOOK = FLOATER_LOOKS.indexOf('shape')

interface Traits {
  /** Rate in 1/s at which it takes up the speed of the air around it. */
  settle: number
  /** How readily it leans into the way it is carried. */
  lean: number
  /** Seconds its exit takes. */
  exit: number
  /** How far below its centre it reaches, in radii: a balloon trails a string. */
  hang: number
}

const TRAITS: readonly Traits[] = [
  { settle: 1.6, lean: 1, exit: 0.5, hang: 4.6 },
  { settle: 2.4, lean: 0, exit: 0.16, hang: 1.5 },
  { settle: 0.9, lean: 0.35, exit: 2, hang: 2.4 },
  { settle: 2, lean: 0.7, exit: 0.6, hang: 1.6 },
]

/** Peak speed in px/s of the weave from side to side at `sway: 1`. */
export const FLOATER_SWAY = 26
/** Radians of lean per px/s of sideways speed, and the most it ever leans. */
const LEAN_PER_SPEED = 0.004
const MAX_LEAN = 0.45
/** Rate in 1/s at which it swings to a new lean. */
const LEAN_RATE = 3.5
/** How fast, in rad/s, it weaves from side to side: each has a rate of its own within this. */
const SWAY_RATE: Range = [0.9, 2.2]
/** Gusts move it less towards and away from the viewer than across the stage. */
const DEPTH_DRIFT = 0.5
const FADE_IN = 0.25
const EXIT_MARGIN = 48

/** Floater options with every default applied and every unit converted. */
export interface FloaterSpec extends Launch {
  /** Indices into {@link FLOATER_LOOKS}. */
  looks: readonly number[]
  /** For the shape look: one entry per shape asked for, each listing its variants. */
  shapes: readonly (readonly Shape[])[]
  size: Range
  colors: readonly Rgb[]
  rise: Range
  wind: number
  turbulence: number
  sway: number
  lifetime: Range
}

/** Fixed-capacity pool of floaters, stored as one flat array. */
export class FloaterStore {
  readonly data: Float32Array
  count = 0

  private readonly order: Uint32Array

  constructor(readonly capacity: number) {
    this.data = new Float32Array(capacity * FLOATER_STRIDE)
    this.order = new Uint32Array(capacity)
  }

  /** Reserves a zeroed slot and returns its offset into `data`, or -1 when the pool is full. */
  alloc(): number {
    if (this.count >= this.capacity) return -1
    const offset = this.count++ * FLOATER_STRIDE
    this.data.fill(0, offset, offset + FLOATER_STRIDE)
    return offset
  }

  /** Removes a floater by moving the last one into its place. */
  remove(index: number): void {
    const last = --this.count
    if (index !== last) {
      this.data.copyWithin(index * FLOATER_STRIDE, last * FLOATER_STRIDE, (last + 1) * FLOATER_STRIDE)
    }
  }

  clear(): void {
    this.count = 0
  }

  /** Floater indices ordered far to near, for back-to-front drawing. */
  depthOrder(): Uint32Array {
    const { data } = this
    const order = this.order.subarray(0, this.count)
    for (let i = 0; i < order.length; i++) order[i] = i
    return order.sort((a, b) => data[a * FLOATER_STRIDE + PZ] - data[b * FLOATER_STRIDE + PZ])
  }
}

/** Adds one floater. Returns false when the pool is full. */
export function spawnFloater(
  store: FloaterStore,
  spec: FloaterSpec,
  rng: Rng,
  view: Viewport,
  effect: number,
): boolean {
  const o = store.alloc()
  if (o < 0) return false
  const d = store.data

  sampleLaunch(spec, rng, view, 1)
  d[o + PX] = launch.x
  d[o + PY] = launch.y
  d[o + PZ] = launch.z
  d[o + VX] = launch.vx
  d[o + VY] = launch.vy
  d[o + VZ] = launch.vz

  const look = pick(rng, spec.looks)
  d[o + LOOK] = look
  d[o + RADIUS] = between(rng, spec.size) / 2
  d[o + ASPECT] = 1
  if (look === SHAPE_LOOK) {
    const shape = pick(rng, pick(rng, spec.shapes))
    d[o + SHAPE] = shape.id
    d[o + TINT] = shape.tint ? 1 : 0
    d[o + ASPECT] = between(rng, shape.aspect)
  }

  const color = pick(rng, spec.colors)
  d[o + RED] = color[0]
  d[o + GREEN] = color[1]
  d[o + BLUE] = color[2]

  d[o + RISE] = between(rng, spec.rise)
  d[o + WIND] = spec.wind
  d[o + TURBULENCE] = spec.turbulence
  d[o + SWAY] = spec.sway
  d[o + SEED] = rng()
  d[o + LIFE] = between(rng, spec.lifetime)
  d[o + EFFECT] = effect
  return true
}

/**
 * Advances every floater by `dt` seconds and removes the ones that have gone
 * or left the stage, reporting each removal's effect slot to `onDeath`.
 *
 * A floater has no flight of its own. It is carried: its velocity settles
 * towards that of the air around it, plus its own steady rise and a slow weave
 * from side to side, and it leans into whichever way that takes it.
 */
export function stepFloaters(
  store: FloaterStore,
  dt: number,
  time: number,
  view: Viewport,
  onDeath: (effect: number) => void,
): void {
  const d = store.data
  const centerX = view.width / 2
  const centerY = view.height / 2
  const zFar = FAR_LIMIT * CAMERA_DISTANCE
  const lean = 1 - 1 / (1 + LEAN_RATE * dt)

  for (let i = 0; i < store.count; ) {
    const o = i * FLOATER_STRIDE
    const traits = TRAITS[d[o + LOOK]]
    const age = (d[o + AGE] += dt)
    const life = d[o + LIFE]
    const seed = d[o + SEED]

    sampleAir(d[o + PX], d[o + PY], time, seed * 6, d[o + WIND], d[o + TURBULENCE])
    const weave = Math.sin(age * (SWAY_RATE[0] + (SWAY_RATE[1] - SWAY_RATE[0]) * seed) + seed * 40) * d[o + SWAY]
    // Implicit, like drag: stable at any step size.
    const settle = 1 - 1 / (1 + traits.settle * dt)
    const vx = (d[o + VX] += (air.x + weave - d[o + VX]) * settle)
    const vy = (d[o + VY] += (air.y - d[o + RISE] - d[o + VY]) * settle)
    let vz = d[o + VZ] + (air.z * DEPTH_DRIFT - d[o + VZ]) * settle
    const x = (d[o + PX] += vx * dt)
    const y = (d[o + PY] += vy * dt)
    let z = d[o + PZ] + vz * dt
    if (z < zFar) {
      z = zFar
      vz = 0
    }
    d[o + VZ] = vz
    d[o + PZ] = z
    d[o + TILT] += (clamp(vx * LEAN_PER_SPEED, -MAX_LEAN, MAX_LEAN) * traits.lean - d[o + TILT]) * lean

    const depth = z / CAMERA_DISTANCE
    const scale = 1 / (1 - depth)
    const screenX = centerX + (x - centerX) * scale
    const screenY = centerY + (y - centerY) * scale
    const reach = d[o + RADIUS] * traits.hang * scale + EXIT_MARGIN

    const gone =
      age >= life ||
      depth >= NEAR_LIMIT ||
      (vy < 0 && screenY + reach < 0) ||
      (vy > 0 && screenY - reach > view.height) ||
      screenX + reach < -view.width * 0.5 ||
      screenX - reach > view.width * 1.5

    if (gone) {
      onDeath(d[o + EFFECT])
      store.remove(i)
      continue
    }

    d[o + EXIT] = clamp(1 - (life - age) / traits.exit, 0, 1)
    d[o + ALPHA] = Math.min(1, age / FADE_IN) * (1 - smoothstep(NEAR_FADE, NEAR_LIMIT, depth))
    i++
  }
}

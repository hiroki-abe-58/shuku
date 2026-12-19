import { CAMERA_DISTANCE, FAR_LIMIT, NEAR_LIMIT } from './camera'
import type { Rgb } from './color'
import type { Viewport } from './launch'
import type { Range } from './math'
import type { Rng } from './random'
import { between, pick } from './random'
import type { SparkLook, SparkPattern } from '../types'

// Layout of one spark inside SparkStore.data.
export const PX = 0
export const PY = 1
export const PZ = 2
export const VX = 3
export const VY = 4
export const VZ = 5
export const RED = 6
export const GREEN = 7
export const BLUE = 8
/** Diameter in px at launch. */
export const SIZE = 9
/** Diameter right now: `SIZE`, grown as the kind says. Recomputed every step. */
export const SPAN = 10
export const AGE = 11
export const LIFE = 12
export const SEED = 13
export const EFFECT = 14
/** How much of the next trail spark is due. */
export const SHED = 15
/** Brightness, recomputed every step from age and flicker. */
export const GLOW = 16
export const SPARK_STRIDE = 17

/** Look ids, as the renderers receive them, are indices into this list. */
export const SPARK_LOOKS: readonly SparkLook[] = ['spark', 'star', 'ring']

/**
 * Drag rate in 1/s at `drag: 1`. A spark launched at speed `v` comes to rest
 * about `v / SPARK_DRAG` pixels away, which is how wide a burst opens.
 */
export const SPARK_DRAG = 1.7

const TURN = Math.PI * 2
/** Turning by this share of a circle from one spark to the next spreads them evenly over a ball. */
const GOLDEN = 0.6180339887
/** A parent slower than this, in px/s, has no heading to measure an angle from. */
const HEADING_SPEED = 1
/** Times per second a twinkling spark changes between lit and dark. */
const FLICKER_RATE = 22
const FLICKER_LIT = 1.5
const FLICKER_DARK = 0.12
const EXIT_MARGIN = 48

/** Scratch output of {@link Pattern.trace}: a point within the unit circle, y up. */
const spot = { x: 0, y: 0 }

/** An outline that the sparks of one burst are laid along. */
export interface Pattern {
  /** Writes the point `t` of the way round the outline, `0..1`, into `spot`. */
  trace(t: number): void
  /** True if it only reads the right way up and facing the viewer. */
  upright: boolean
}

const STAR_POINTS = 5
const STAR_WAIST = 0.42

export const PATTERNS: Readonly<Record<Exclude<SparkPattern, 'cone'>, Pattern>> = {
  ring: {
    upright: false,
    trace(t) {
      spot.x = Math.cos(t * TURN)
      spot.y = Math.sin(t * TURN)
    },
  },
  heart: {
    upright: true,
    trace(t) {
      const a = t * TURN
      const sin = Math.sin(a)
      spot.x = sin * sin * sin
      spot.y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2.5) / 16
    },
  },
  star: {
    upright: true,
    trace(t) {
      // Straight lines between corners that are alternately far out and close in.
      const along = t * STAR_POINTS * 2
      const corner = Math.floor(along)
      const mix = along - corner
      const from = Math.PI / 2 + (corner * Math.PI) / STAR_POINTS
      const to = from + Math.PI / STAR_POINTS
      const fromRadius = corner % 2 ? STAR_WAIST : 1
      const toRadius = corner % 2 ? 1 : STAR_WAIST
      spot.x = Math.cos(from) * fromRadius * (1 - mix) + Math.cos(to) * toRadius * mix
      spot.y = Math.sin(from) * fromRadius * (1 - mix) + Math.sin(to) * toRadius * mix
    },
  },
}

/** Spark options with every default applied and every unit converted. */
export interface SparkKind {
  /** Radians, anticlockwise from the +x axis as seen on screen, or from the heading of the parent. */
  angle: number
  spread: number
  /** The outline a burst is laid along, or null to fill the cone. */
  pattern: Pattern | null
  velocity: Range
  inherit: number
  depth: number
  /** Null takes the colour of the parent. */
  colors: readonly Rgb[] | null
  size: Range
  lifetime: Range
  /** Downward acceleration in px/s². */
  gravity: number
  /** Rate in 1/s at which a spark takes up the speed of the air. */
  drag: number
  wind: number
  /** Index into {@link SPARK_LOOKS}. */
  look: number
  glow: number
  twinkle: number
  streak: number
  fadeIn: number
  fadeOut: number
  grow: number
  trail: { kind: SparkKind; rate: number } | null
  splits: readonly { kind: SparkKind; count: number }[]
}

/**
 * What the next sparks are launched from: a point and, for the children of a
 * spark, the velocity and colour they inherit.
 */
export const source = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, red: 1, green: 1, blue: 1 }

/** Fixed-capacity pool of sparks: one flat array, and beside it what kind each spark is. */
export class SparkStore {
  readonly kinds: SparkKind[] = []
  count = 0

  private buffer: Float32Array | undefined

  constructor(readonly capacity: number) {}

  /**
   * The array is the largest a stage holds, and is made when it is first asked
   * for: a stage that never lights a spark never pays for it. Check `count`
   * before reading it.
   */
  get data(): Float32Array {
    return (this.buffer ??= new Float32Array(this.capacity * SPARK_STRIDE))
  }

  /** Reserves a zeroed slot and returns its offset into `data`, or -1 when the pool is full. */
  alloc(kind: SparkKind): number {
    if (this.count >= this.capacity) return -1
    const index = this.count++
    const offset = index * SPARK_STRIDE
    this.kinds[index] = kind
    this.data.fill(0, offset, offset + SPARK_STRIDE)
    return offset
  }

  /** Removes a spark by moving the last one into its place. */
  remove(index: number): void {
    const last = --this.count
    if (index === last) return
    this.data.copyWithin(index * SPARK_STRIDE, last * SPARK_STRIDE, (last + 1) * SPARK_STRIDE)
    this.kinds[index] = this.kinds[last]
  }

  clear(): void {
    this.count = 0
    this.kinds.length = 0
  }
}

/**
 * Launches `count` sparks of one kind from {@link source}, spread evenly over
 * the kind's cone or along its outline. `place`, if given, moves the source
 * before each of them. Returns how many fitted in the pool.
 */
export function scatter(
  store: SparkStore,
  kind: SparkKind,
  count: number,
  rng: Rng,
  effect: number,
  place?: () => void,
): number {
  const d = store.data
  const { pattern } = kind
  const roll = rng()

  // The axis of the cone, and two more to open it along. The kind's angle is
  // measured on screen, or from the heading of a parent that has one.
  const speed = Math.hypot(source.vx, source.vy, source.vz)
  const moving = speed > HEADING_SPEED
  const heading = kind.angle + (moving ? Math.atan2(-source.vy, source.vx) : 0)
  const axisZ = moving ? source.vz / speed : 0
  const flat = Math.sqrt(1 - axisZ * axisZ)
  const axisX = Math.cos(heading) * flat
  const axisY = -Math.sin(heading) * flat
  const sideX = -Math.sin(heading)
  const sideY = -Math.cos(heading)
  const reach = 1 - Math.cos(kind.spread / 2)

  // An outline is turned in its own plane, tipped back and swung aside, the
  // same for every spark of the burst. One that has to be read stays upright.
  const turn = pattern && !pattern.upright ? roll * TURN : 0
  const pitch = pattern && !pattern.upright ? (rng() - 0.5) * 2.4 : 0
  const yaw = pattern ? (rng() - 0.5) * (pattern.upright ? 0.7 : 1.4) : 0
  const cosTurn = Math.cos(turn)
  const sinTurn = Math.sin(turn)
  const cosYaw = Math.cos(yaw)
  const sinYaw = Math.sin(yaw)

  let born = 0
  for (let i = 0; i < count; i++) {
    place?.()
    const o = store.alloc(kind)
    if (o < 0) break
    const u = (i + rng()) / count

    let dx: number
    let dy: number
    let dz: number
    if (pattern) {
      pattern.trace(u)
      const x = spot.x * cosTurn - spot.y * sinTurn
      const y = spot.x * sinTurn + spot.y * cosTurn
      const back = y * Math.sin(pitch)
      dx = x * cosYaw + back * sinYaw
      dy = -y * Math.cos(pitch)
      dz = back * cosYaw - x * sinYaw
    } else {
      // Equal steps in the cosine of the angle off the axis cover the cone
      // evenly; the golden turn keeps neighbours apart.
      const cos = 1 - u * reach
      const sin = Math.sqrt(Math.max(1 - cos * cos, 0))
      const around = (roll + i * GOLDEN) * TURN
      const across = Math.cos(around) * sin
      const beyond = Math.sin(around) * sin
      dx = axisX * cos + sideX * across - axisZ * sideY * beyond
      dy = axisY * cos + sideY * across + axisZ * sideX * beyond
      dz = axisZ * cos - flat * beyond
    }

    const launchSpeed = between(rng, kind.velocity)
    d[o + PX] = source.x
    d[o + PY] = source.y
    d[o + PZ] = source.z
    d[o + VX] = dx * launchSpeed + source.vx * kind.inherit
    d[o + VY] = dy * launchSpeed + source.vy * kind.inherit
    d[o + VZ] = dz * launchSpeed * kind.depth + source.vz * kind.inherit

    if (kind.colors) {
      const color = pick(rng, kind.colors)
      d[o + RED] = color[0]
      d[o + GREEN] = color[1]
      d[o + BLUE] = color[2]
    } else {
      d[o + RED] = source.red
      d[o + GREEN] = source.green
      d[o + BLUE] = source.blue
    }

    d[o + SIZE] = d[o + SPAN] = between(rng, kind.size)
    d[o + LIFE] = between(rng, kind.lifetime)
    d[o + SEED] = rng()
    d[o + EFFECT] = effect
    born++
  }
  return born
}

/** Points {@link source} at the spark at offset `o`. */
function launchFrom(d: Float32Array, o: number): void {
  source.x = d[o + PX]
  source.y = d[o + PY]
  source.z = d[o + PZ]
  source.vx = d[o + VX]
  source.vy = d[o + VY]
  source.vz = d[o + VZ]
  source.red = d[o + RED]
  source.green = d[o + GREEN]
  source.blue = d[o + BLUE]
}

/**
 * Advances every spark by `dt` seconds.
 *
 * A spark is a point with drag and a little weight. What makes fireworks of
 * it is what it leaves behind: sparks shed along its path, and the bursts it
 * splits into when it burns out. `born` and `died` report, per effect slot,
 * the sparks that came and went.
 */
export function stepSparks(
  store: SparkStore,
  dt: number,
  time: number,
  view: Viewport,
  rng: Rng,
  born: (effect: number, count: number) => void,
  died: (effect: number) => void,
): void {
  if (store.count === 0) return
  const d = store.data
  const { kinds } = store
  const centerX = view.width / 2
  const centerY = view.height / 2
  const zFar = FAR_LIMIT * CAMERA_DISTANCE
  const beat = time * FLICKER_RATE

  // Backwards: a removal moves the last spark into the gap, and sparks born
  // during the step are added at the end. Going down, neither is met twice.
  for (let i = store.count - 1; i >= 0; i--) {
    const o = i * SPARK_STRIDE
    const kind = kinds[i]
    const effect = d[o + EFFECT]
    const age = (d[o + AGE] += dt)
    const life = d[o + LIFE]

    if (age >= life) {
      const { splits } = kind
      if (splits.length > 0) launchFrom(d, o)
      // Its place is given up first, so that a full pool still has room for what it turns into.
      store.remove(i)
      let children = 0
      for (const split of splits) children += scatter(store, split.kind, split.count, rng, effect)
      if (children > 0) born(effect, children)
      died(effect)
      continue
    }

    // Implicit drag: stable at any step size.
    const keep = 1 / (1 + kind.drag * dt)
    const vx = kind.wind + (d[o + VX] - kind.wind) * keep
    const vy = d[o + VY] * keep + kind.gravity * dt
    let vz = d[o + VZ] * keep
    const x = (d[o + PX] += vx * dt)
    const y = (d[o + PY] += vy * dt)
    let z = d[o + PZ] + vz * dt
    if (z < zFar) {
      z = zFar
      vz = 0
    }
    d[o + VX] = vx
    d[o + VY] = vy
    d[o + VZ] = vz
    d[o + PZ] = z

    const span = (d[o + SPAN] = d[o + SIZE] * (1 + (kind.grow - 1) * (age / life)))
    const depth = z / CAMERA_DISTANCE
    const scale = 1 / (1 - depth)
    const screenX = centerX + (x - centerX) * scale
    const screenY = centerY + (y - centerY) * scale
    const margin = span * scale + EXIT_MARGIN
    if (
      depth >= NEAR_LIMIT ||
      (vy > 0 && screenY - margin > view.height) ||
      screenX + margin < -view.width * 0.5 ||
      screenX - margin > view.width * 1.5
    ) {
      died(effect)
      store.remove(i)
      continue
    }

    const { trail } = kind
    if (trail) {
      let due = d[o + SHED] + trail.rate * dt
      if (due >= 1) {
        launchFrom(d, o)
        let shed = 0
        for (; due >= 1; due--) {
          // Each is dropped at a moment of its own within the step, where the
          // spark was then, so that a fast one leaves a line and not clumps.
          const ago = rng() * dt
          source.x = x - vx * ago
          source.y = y - vy * ago
          source.z = z - vz * ago
          if (scatter(store, trail.kind, 1, rng, effect) === 0) break
          d[(store.count - 1) * SPARK_STRIDE + AGE] = ago
          shed++
        }
        born(effect, shed)
        // What a full pool had no room for is not owed later.
        due -= Math.floor(due)
      }
      d[o + SHED] = due
    }

    const part = age / life
    let glow = kind.glow
    if (part < kind.fadeIn) glow *= part / kind.fadeIn
    if (1 - part < kind.fadeOut) glow *= (1 - part) / kind.fadeOut
    if (kind.twinkle > 0) {
      // A cheap hash of which beat it is, different for every spark.
      const noise = Math.sin((Math.floor(beat + d[o + SEED] * 7) + d[o + SEED] * 31.7) * 12.9898) * 43758.5453
      const lit = noise - Math.floor(noise) > 0.5 ? FLICKER_LIT : FLICKER_DARK
      glow *= 1 + kind.twinkle * (lit - 1)
    }
    d[o + GLOW] = glow
  }
}

import { GRAVITY, air, sampleAir } from './air'
import { CAMERA_DISTANCE, NEAR_FADE, NEAR_LIMIT, perspectiveScale } from './camera'
import type { Viewport } from './launch'
import { smoothstep } from './math'

/** Points along each streamer. The head leads; the rest are dragged behind it. */
export const RIBBON_NODES = 22
const NODE_FLOATS = RIBBON_NODES * 3

// Layout of one streamer inside RibbonStore.data.
/** Distance between neighbouring nodes once the streamer is pulled taut. */
export const R_SEGMENT = 0
export const R_HALF_WIDTH = 1
/** Twist angle at the head; it advances along the length by R_TWIST_RATE per node. */
export const R_TWIST = 2
export const R_TWIST_RATE = 3
export const R_TWIST_SPEED = 4
/** The head's side-to-side weave: phase, frequency, and peak turning rate in rad/s. */
export const R_WEAVE = 5
export const R_WEAVE_FREQ = 6
export const R_WEAVE_TURN = 7
export const R_RED = 8
export const R_GREEN = 9
export const R_BLUE = 10
export const R_MATERIAL = 11
export const R_SEED = 12
export const R_AGE = 13
export const R_LIFE = 14
export const R_EFFECT = 15
export const R_GRAVITY_SCALE = 16
export const R_DRAG = 17
export const R_WIND = 18
export const R_TURBULENCE = 19
export const R_ALPHA = 20
export const RIBBON_STRIDE = 21

/** Streamers are light for their area: they sink at roughly half the rate of free fall. */
const BUOYANCY = 0.5
const HEAD_DRAG = 2.2
/** The body sheds speed more slowly than the head, so it swings past and hangs below it. */
const BODY_DRAG = 1.5
const FADE_OUT = 0.6
const EXIT_MARGIN = 48

/** Fixed-capacity pool of streamers: per-streamer scalars plus node positions and velocities. */
export class RibbonStore {
  readonly data: Float32Array
  readonly nodes: Float32Array
  readonly velocities: Float32Array
  count = 0

  constructor(readonly capacity: number) {
    this.data = new Float32Array(capacity * RIBBON_STRIDE)
    this.nodes = new Float32Array(capacity * NODE_FLOATS)
    this.velocities = new Float32Array(capacity * NODE_FLOATS)
  }

  /** Reserves a zeroed streamer and returns its index, or -1 when the pool is full. */
  alloc(): number {
    if (this.count >= this.capacity) return -1
    const index = this.count++
    this.data.fill(0, index * RIBBON_STRIDE, (index + 1) * RIBBON_STRIDE)
    this.nodes.fill(0, index * NODE_FLOATS, (index + 1) * NODE_FLOATS)
    this.velocities.fill(0, index * NODE_FLOATS, (index + 1) * NODE_FLOATS)
    return index
  }

  remove(index: number): void {
    const last = --this.count
    if (index === last) return
    this.data.copyWithin(index * RIBBON_STRIDE, last * RIBBON_STRIDE, (last + 1) * RIBBON_STRIDE)
    this.nodes.copyWithin(index * NODE_FLOATS, last * NODE_FLOATS, (last + 1) * NODE_FLOATS)
    this.velocities.copyWithin(index * NODE_FLOATS, last * NODE_FLOATS, (last + 1) * NODE_FLOATS)
  }

  clear(): void {
    this.count = 0
  }
}

/**
 * Advances every streamer by `dt` seconds and removes the expired ones.
 *
 * The head is a free particle that weaves from side to side. Each following
 * node coasts on its own momentum and is pulled along only once it lags more
 * than one segment behind its neighbour, so a streamer unrolls from its launch
 * point, whips through turns and crumples when the head stalls.
 */
export function stepRibbons(
  store: RibbonStore,
  dt: number,
  time: number,
  view: Viewport,
  onDeath: (effect: number) => void,
): void {
  const d = store.data
  const p = store.nodes
  const v = store.velocities
  const centerY = view.height / 2

  for (let i = 0; i < store.count; ) {
    const o = i * RIBBON_STRIDE
    const n = i * NODE_FLOATS
    const age = (d[o + R_AGE] += dt)
    const life = d[o + R_LIFE]
    const drag = d[o + R_DRAG]
    const fall = GRAVITY * BUOYANCY * d[o + R_GRAVITY_SCALE] * dt
    const phase = d[o + R_SEED] * 6

    d[o + R_TWIST] += d[o + R_TWIST_SPEED] * dt
    const weave = (d[o + R_WEAVE] += d[o + R_WEAVE_FREQ] * dt)

    // Head.
    sampleAir(p[n], p[n + 1], time, phase, d[o + R_WIND], d[o + R_TURBULENCE])
    const headKeep = 1 / (1 + HEAD_DRAG * drag * dt)
    let vx = air.x + (v[n] - air.x) * headKeep
    let vy = air.y + (v[n + 1] - air.y) * headKeep + fall
    let vz = air.z + (v[n + 2] - air.z) * headKeep
    // Weaving steers the heading left and right. It turns the velocity rather than
    // pushing on it, so a slow streamer snakes gently instead of circling on the spot,
    // and a fast one gains no speed from its turns.
    const turn = d[o + R_WEAVE_TURN] * dt
    const steer = Math.cos(weave) * turn
    const cos = Math.cos(steer)
    const sin = Math.sin(steer)
    vz += Math.sin(weave * 0.63 + phase) * turn * 0.35 * Math.hypot(vx, vy)
    const turnedX = vx * cos - vy * sin
    vy = vx * sin + vy * cos
    vx = turnedX
    v[n] = vx
    v[n + 1] = vy
    v[n + 2] = vz
    p[n] += vx * dt
    p[n + 1] += vy * dt
    p[n + 2] += vz * dt

    // Body: predict, pull back within reach of the node ahead, derive velocity.
    const segment = d[o + R_SEGMENT]
    const bodyKeep = 1 / (1 + BODY_DRAG * drag * dt)
    let top = p[n + 1] + (p[n + 1] - centerY) * (perspectiveScale(p[n + 2]) - 1)
    let nearest = p[n + 2]
    for (let j = 1; j < RIBBON_NODES; j++) {
      const k = n + j * 3
      const x0 = p[k]
      const y0 = p[k + 1]
      const z0 = p[k + 2]
      sampleAir(x0, y0, time, phase, d[o + R_WIND], d[o + R_TURBULENCE])
      let x = x0 + (air.x + (v[k] - air.x) * bodyKeep) * dt
      let y = y0 + (air.y + (v[k + 1] - air.y) * bodyKeep + fall) * dt
      let z = z0 + (air.z + (v[k + 2] - air.z) * bodyKeep) * dt

      const dx = x - p[k - 3]
      const dy = y - p[k - 2]
      const dz = z - p[k - 1]
      const stretch = Math.hypot(dx, dy, dz)
      if (stretch > segment) {
        const pull = segment / stretch
        x = p[k - 3] + dx * pull
        y = p[k - 2] + dy * pull
        z = p[k - 1] + dz * pull
      }
      v[k] = (x - x0) / dt
      v[k + 1] = (y - y0) / dt
      v[k + 2] = (z - z0) / dt
      p[k] = x
      p[k + 1] = y
      p[k + 2] = z

      top = Math.min(top, y + (y - centerY) * (perspectiveScale(z) - 1))
      nearest = Math.max(nearest, z)
    }

    // Like a piece, a streamer fades out as it nears the camera and is gone before it gets there.
    const depth = nearest / CAMERA_DISTANCE
    if (age >= life || depth >= NEAR_LIMIT || top - EXIT_MARGIN > view.height) {
      onDeath(d[o + R_EFFECT])
      store.remove(i)
      continue
    }
    d[o + R_ALPHA] =
      Math.min(1, (life - age) / FADE_OUT) * (1 - smoothstep(NEAR_FADE, NEAR_LIMIT, depth))
    i++
  }
}

/** Per node: centre, unit tangent and unit width direction. */
export const FRAME_FLOATS = 9

/**
 * Computes the oriented cross-section at every node of streamer `index` into
 * `out`. The width direction rotates about the tangent along the length, which
 * is what twists the strip and shows its two faces in turn.
 */
export function ribbonFrames(store: RibbonStore, index: number, out: Float32Array): void {
  const p = store.nodes
  const n = index * NODE_FLOATS
  const o = index * RIBBON_STRIDE
  const twist = store.data[o + R_TWIST]
  const twistRate = store.data[o + R_TWIST_RATE]
  let tx = 0
  let ty = 1
  let tz = 0

  for (let j = 0; j < RIBBON_NODES; j++) {
    const k = n + j * 3
    const before = n + Math.max(j - 1, 0) * 3
    const after = n + Math.min(j + 1, RIBBON_NODES - 1) * 3
    const dx = p[before] - p[after]
    const dy = p[before + 1] - p[after + 1]
    const dz = p[before + 2] - p[after + 2]
    const length = Math.hypot(dx, dy, dz)
    // Nodes still bunched at the launch point have no direction; reuse the last one.
    if (length > 1e-3) {
      tx = dx / length
      ty = dy / length
      tz = dz / length
    }

    // Reference side vector: perpendicular to the tangent, lying in the screen plane.
    let sx = ty
    let sy = -tx
    const flat = Math.hypot(sx, sy)
    if (flat > 1e-3) {
      sx /= flat
      sy /= flat
    } else {
      sx = 1
      sy = 0
    }
    // Second reference, perpendicular to both: tangent × side.
    const ux = -tz * sy
    const uy = tz * sx
    const uz = tx * sy - ty * sx

    const angle = twist + twistRate * j
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const f = j * FRAME_FLOATS
    out[f] = p[k]
    out[f + 1] = p[k + 1]
    out[f + 2] = p[k + 2]
    out[f + 3] = tx
    out[f + 4] = ty
    out[f + 5] = tz
    out[f + 6] = sx * cos + ux * sin
    out[f + 7] = sy * cos + uy * sin
    out[f + 8] = uz * sin
  }
}

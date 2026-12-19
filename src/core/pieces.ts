import { GRAVITY, air, sampleAir } from './air'
import { CAMERA_DISTANCE, FAR_LIMIT, NEAR_FADE, NEAR_LIMIT } from './camera'
import { smoothstep } from './math'
import type { Rng } from './random'

// Layout of one piece inside PieceStore.data.
export const PX = 0
export const PY = 1
export const PZ = 2
export const VX = 3
export const VY = 4
export const VZ = 5
/** Orientation quaternion (x, y, z, w). */
export const QX = 6
export const QY = 7
export const QZ = 8
export const QW = 9
/** Angular velocity in rad/s, world frame. */
export const WX = 10
export const WY = 11
export const WZ = 12
/** Half extents along the piece's own x (long) and y (short) axes. */
export const HW = 13
export const HH = 14
/** Drag rates in 1/s for air hitting the face and air sliding along it. */
export const DRAG_FACE = 15
export const DRAG_EDGE = 16
export const ALIGN = 17
export const TUMBLE = 18
export const GRAVITY_SCALE = 19
export const WIND = 20
export const TURBULENCE = 21
export const RED = 22
export const GREEN = 23
export const BLUE = 24
export const SHAPE = 25
export const TINT = 26
export const MATERIAL = 27
export const SEED = 28
export const AGE = 29
export const LIFE = 30
export const EFFECT = 31
/** Opacity, recomputed every step from age and depth. */
export const ALPHA = 32
/** Rate in rad/s, signed, at which the piece's preferred heading circles (see SWAY_TILT). */
export const SWAY = 33
export const PIECE_STRIDE = 34

/** A typical falling speed in px/s; aerodynamic torques are scaled against it. */
const SPEED_REF = 260
/** Launch speeds are far above falling speeds; cap their influence on torque. */
const TORQUE_SPEED_CAP = SPEED_REF * 2.3
/** How quickly, in 1/s, spin relaxes towards the piece's natural tumble rate. */
const SPIN_SETTLE = 2.5
const MAX_SPIN = 42
/** Random angular kicks in rad/s per √s at `turbulence: 1`. */
const TORQUE_NOISE = 9
/**
 * A piece turns broadside to the air it moves through. In a straight fall that
 * would leave it level, edge-on to the camera and motionless. So the direction
 * it aligns to is tilted off the airflow, and the tilt slowly circles: the
 * piece banks, glides the way it leans, and spirals down like a falling leaf.
 * The tilt leans more towards and away from the viewer than sideways, which
 * keeps faces turned to the camera.
 */
const SWAY_TILT = 0.9
const SWAY_SIDEWAYS = 0.5
const FADE_OUT = 0.6
const EXIT_MARGIN = 48
const DEPTH_BUCKETS = 1024

export interface Viewport {
  readonly width: number
  readonly height: number
}

/** Fixed-capacity pool of pieces, stored as one flat array for cache-friendly stepping. */
export class PieceStore {
  readonly data: Float32Array
  count = 0

  private readonly order: Uint32Array
  private readonly keys: Uint16Array
  private readonly buckets = new Uint32Array(DEPTH_BUCKETS)

  constructor(readonly capacity: number) {
    this.data = new Float32Array(capacity * PIECE_STRIDE)
    this.order = new Uint32Array(capacity)
    this.keys = new Uint16Array(capacity)
  }

  /** Reserves a zeroed slot and returns its offset into `data`, or -1 when the pool is full. */
  alloc(): number {
    if (this.count >= this.capacity) return -1
    const offset = this.count++ * PIECE_STRIDE
    this.data.fill(0, offset, offset + PIECE_STRIDE)
    return offset
  }

  /** Removes a piece by moving the last one into its place. */
  remove(index: number): void {
    const last = --this.count
    if (index !== last) {
      this.data.copyWithin(index * PIECE_STRIDE, last * PIECE_STRIDE, (last + 1) * PIECE_STRIDE)
    }
  }

  clear(): void {
    this.count = 0
  }

  /**
   * Piece indices ordered far to near, for back-to-front drawing. Only the
   * first `count` entries are meaningful. A counting sort keeps this linear.
   */
  depthOrder(): Uint32Array {
    const { data, count, order, keys, buckets } = this
    const zMin = FAR_LIMIT * CAMERA_DISTANCE
    const scale = (DEPTH_BUCKETS - 1) / ((NEAR_LIMIT - FAR_LIMIT) * CAMERA_DISTANCE)

    buckets.fill(0)
    for (let i = 0; i < count; i++) {
      const bucket = Math.min(Math.max(((data[i * PIECE_STRIDE + PZ] - zMin) * scale) | 0, 0), DEPTH_BUCKETS - 1)
      keys[i] = bucket
      buckets[bucket]++
    }
    let start = 0
    for (let bucket = 0; bucket < DEPTH_BUCKETS; bucket++) {
      const size = buckets[bucket]
      buckets[bucket] = start
      start += size
    }
    for (let i = 0; i < count; i++) order[buckets[keys[i]]++] = i
    return order
  }
}

/**
 * Advances every piece by `dt` seconds and removes the ones that have expired
 * or left the stage, reporting each removal's effect slot to `onDeath`.
 *
 * The flight model is deliberately small:
 * - Drag is anisotropic. Air pushing on the face slows a piece far more than
 *   air sliding along it, so a tilted piece glides sideways. That alone gives
 *   the zig-zag of falling paper.
 * - A torque turns the piece broadside to the airflow, so it rocks.
 * - Spin relaxes to a natural rate that grows with airspeed, so a piece keeps
 *   tumbling for as long as it falls instead of spinning down.
 */
export function stepPieces(
  store: PieceStore,
  dt: number,
  time: number,
  view: Viewport,
  rng: Rng,
  onDeath: (effect: number) => void,
): void {
  const d = store.data
  const centerX = view.width / 2
  const centerY = view.height / 2
  const noise = TORQUE_NOISE * Math.sqrt(dt)
  const zFar = FAR_LIMIT * CAMERA_DISTANCE

  for (let i = 0; i < store.count; ) {
    const o = i * PIECE_STRIDE
    const age = (d[o + AGE] += dt)
    const life = d[o + LIFE]

    const qx = d[o + QX]
    const qy = d[o + QY]
    const qz = d[o + QZ]
    const qw = d[o + QW]
    // The face normal: the piece's own z axis in world space.
    const nx = 2 * (qx * qz + qw * qy)
    const ny = 2 * (qy * qz - qw * qx)
    const nz = 1 - 2 * (qx * qx + qy * qy)

    const turbulence = d[o + TURBULENCE]
    sampleAir(d[o + PX], d[o + PY], time, d[o + SEED] * 6, d[o + WIND], turbulence)

    // Velocity relative to the air, split into the part hitting the face and the rest.
    let rx = d[o + VX] - air.x
    let ry = d[o + VY] - air.y
    let rz = d[o + VZ] - air.z
    const speed = Math.hypot(rx, ry, rz)
    const facing = rx * nx + ry * ny + rz * nz

    let wx = d[o + WX]
    let wy = d[o + WY]
    let wz = d[o + WZ]

    if (speed > 1) {
      const torqueSpeed = Math.min(speed, TORQUE_SPEED_CAP)
      // Direction of the airflow, tilted by the circling sway (see SWAY_TILT).
      const sway = d[o + SEED] * 40 + age * d[o + SWAY]
      let hx = rx / speed + SWAY_TILT * SWAY_SIDEWAYS * Math.cos(sway)
      let hy = ry / speed
      let hz = rz / speed + SWAY_TILT * Math.sin(sway)
      const tilt = 1 / Math.hypot(hx, hy, hz)
      hx *= tilt
      hy *= tilt
      hz *= tilt
      // Torque n × h, scaled by n·h, rotates the normal onto the flow axis.
      const align = d[o + ALIGN] * torqueSpeed * (nx * hx + ny * hy + nz * hz) * dt
      wx += align * (ny * hz - nz * hy)
      wy += align * (nz * hx - nx * hz)
      wz += align * (nx * hy - ny * hx)
    }

    if (turbulence > 0) {
      const kick = noise * turbulence
      wx += (rng() - 0.5) * kick
      wy += (rng() - 0.5) * kick
      wz += (rng() - 0.5) * kick
    }

    const spin = Math.hypot(wx, wy, wz)
    if (spin > 1e-4) {
      const natural = d[o + TUMBLE] * (0.3 + 0.7 * Math.min(speed, TORQUE_SPEED_CAP) / SPEED_REF)
      let gain = 1 + SPIN_SETTLE * Math.max(1 - spin / natural, -4) * dt
      if (spin * gain > MAX_SPIN) gain = MAX_SPIN / spin
      wx *= gain
      wy *= gain
      wz *= gain
    }
    d[o + WX] = wx
    d[o + WY] = wy
    d[o + WZ] = wz

    // q += ½ dt · ω ⊗ q, then renormalise.
    const hx = 0.5 * dt * wx
    const hy = 0.5 * dt * wy
    const hz = 0.5 * dt * wz
    const ax = qx + hx * qw + hy * qz - hz * qy
    const ay = qy + hy * qw + hz * qx - hx * qz
    const az = qz + hz * qw + hx * qy - hy * qx
    const aw = qw - hx * qx - hy * qy - hz * qz
    const norm = 1 / Math.hypot(ax, ay, az, aw)
    d[o + QX] = ax * norm
    d[o + QY] = ay * norm
    d[o + QZ] = az * norm
    d[o + QW] = aw * norm

    // Implicit drag: stable at any step size, unlike v -= k·v·dt.
    const faceKeep = facing / (1 + d[o + DRAG_FACE] * dt)
    const edgeKeep = 1 / (1 + d[o + DRAG_EDGE] * dt)
    rx = (rx - facing * nx) * edgeKeep + faceKeep * nx
    ry = (ry - facing * ny) * edgeKeep + faceKeep * ny
    rz = (rz - facing * nz) * edgeKeep + faceKeep * nz

    const vx = rx + air.x
    const vy = ry + air.y + GRAVITY * d[o + GRAVITY_SCALE] * dt
    let vz = rz + air.z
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

    const depth = z / CAMERA_DISTANCE
    const scale = 1 / (1 - depth)
    const screenX = centerX + (x - centerX) * scale
    const screenY = centerY + (y - centerY) * scale
    const reach = Math.max(d[o + HW], d[o + HH]) * scale + EXIT_MARGIN

    const gone =
      age >= life ||
      depth >= NEAR_LIMIT ||
      (vy > 0 && screenY - reach > view.height) ||
      screenX + reach < -view.width * 0.5 ||
      screenX - reach > view.width * 1.5

    if (gone) {
      onDeath(d[o + EFFECT])
      store.remove(i)
      continue
    }

    d[o + ALPHA] =
      Math.min(1, (life - age) / FADE_OUT) * (1 - smoothstep(NEAR_FADE, NEAR_LIMIT, depth))
    i++
  }
}

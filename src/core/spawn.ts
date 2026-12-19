import { perspectiveScale } from './camera'
import type { Rgb } from './color'
import { FLIGHT } from './materials'
import type { Range } from './math'
import * as P from './pieces'
import type { PieceStore, Viewport } from './pieces'
import type { Rng } from './random'
import { between, pick } from './random'
import * as R from './ribbons'
import type { RibbonStore } from './ribbons'
import type { Shape } from '../shapes/registry'

/** Spawn options with every default applied and every unit converted. */
export interface SpawnSpec {
  /** Launch volume in stage pixels: `x` and `y` as it appears on screen, `z` its depth. */
  x: Range
  y: Range
  z: Range
  /** Radians, measured anticlockwise from the +x axis as seen on screen. */
  angle: number
  spread: number
  velocity: Range
  size: Range
  colors: readonly Rgb[]
  /** One entry per shape asked for, each listing the variants of that shape. */
  shapes: readonly (readonly Shape[])[]
  /** Material ids. */
  materials: readonly number[]
  gravity: number
  drag: number
  wind: number
  turbulence: number
  spin: number
  depth: number
  lifetime: number
  ribbonLength: Range
  ribbonWidth: Range
}

/** Drag rates in 1/s of tissue paper at `drag: 1`, for air hitting the face and sliding past it. */
const DRAG_FACE = 8
const DRAG_EDGE = 1.8
/** Pieces of the same cut still differ a little in weight. */
const HEFT: Range = [0.8, 1.25]
/** Spin, in rad/s, that the launch itself gives a piece. */
const LAUNCH_SPIN: Range = [6, 26]
/** How fast, in rad/s, a falling piece circles as it spirals down. */
const SWAY_RATE: Range = [1.2, 3.8]
/** The cone never opens further than this towards the viewer, however wide the spread. */
const MAX_DEPTH_SPREAD = 2.2
/** Dye lots vary: each piece is tinted slightly lighter or darker. */
const SHADE: Range = [0.93, 1.05]
const LIFE_JITTER: Range = [0.85, 1.15]
/** Streamers leave the cannon faster than loose paper. */
const RIBBON_SPEED = 1.15

const launch = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }

/** Picks a start position and velocity inside the spec's launch volume and cone. */
function sampleLaunch(spec: SpawnSpec, rng: Rng, view: Viewport, speedScale: number): void {
  const heading = spec.angle + (rng() - 0.5) * spec.spread
  const lean = (rng() - 0.5) * Math.min(spec.spread, MAX_DEPTH_SPREAD) * spec.depth
  const speed = between(rng, spec.velocity) * speedScale
  const flat = Math.cos(lean) * speed
  const screenX = between(rng, spec.x)
  const screenY = between(rng, spec.y)
  launch.z = between(rng, spec.z)
  // Perspective draws distant things nearer the middle. Undoing it here puts a
  // far layer just as far off the edge of the stage as a near one.
  const outward = 1 / perspectiveScale(launch.z)
  launch.x = view.width / 2 + (screenX - view.width / 2) * outward
  launch.y = view.height / 2 + (screenY - view.height / 2) * outward
  launch.vx = Math.cos(heading) * flat
  launch.vy = -Math.sin(heading) * flat
  launch.vz = Math.sin(lean) * speed
}

/** Adds one piece. Returns false when the pool is full. */
export function spawnPiece(
  store: PieceStore,
  spec: SpawnSpec,
  rng: Rng,
  view: Viewport,
  effect: number,
): boolean {
  const o = store.alloc()
  if (o < 0) return false
  const d = store.data

  sampleLaunch(spec, rng, view, 1)
  d[o + P.PX] = launch.x
  d[o + P.PY] = launch.y
  d[o + P.PZ] = launch.z
  d[o + P.VX] = launch.vx
  d[o + P.VY] = launch.vy
  d[o + P.VZ] = launch.vz

  // A uniformly random orientation (Shoemake).
  const u = rng()
  const a = rng() * Math.PI * 2
  const b = rng() * Math.PI * 2
  const s0 = Math.sqrt(1 - u)
  const s1 = Math.sqrt(u)
  d[o + P.QX] = s0 * Math.sin(a)
  d[o + P.QY] = s0 * Math.cos(a)
  d[o + P.QZ] = s1 * Math.sin(b)
  d[o + P.QW] = s1 * Math.cos(b)

  // A uniformly random spin axis.
  const axisZ = rng() * 2 - 1
  const axisR = Math.sqrt(1 - axisZ * axisZ)
  const axisA = rng() * Math.PI * 2
  const spin = between(rng, LAUNCH_SPIN) * spec.spin
  d[o + P.WX] = Math.cos(axisA) * axisR * spin
  d[o + P.WY] = Math.sin(axisA) * axisR * spin
  d[o + P.WZ] = axisZ * spin

  const shape = pick(rng, pick(rng, spec.shapes))
  const halfWidth = between(rng, spec.size) / 2
  d[o + P.HW] = halfWidth
  d[o + P.HH] = halfWidth * between(rng, shape.aspect)
  d[o + P.SHAPE] = shape.id
  d[o + P.TINT] = shape.tint ? 1 : 0

  const material = pick(rng, spec.materials)
  const flight = FLIGHT[material]
  const drag = (spec.drag * flight.drag) / between(rng, HEFT)
  d[o + P.MATERIAL] = material
  d[o + P.DRAG_FACE] = DRAG_FACE * drag
  d[o + P.DRAG_EDGE] = DRAG_EDGE * drag
  d[o + P.ALIGN] = between(rng, flight.align)
  d[o + P.TUMBLE] = between(rng, flight.tumble) * spec.spin
  d[o + P.SWAY] = between(rng, SWAY_RATE) * (rng() < 0.5 ? -1 : 1)
  d[o + P.GRAVITY_SCALE] = spec.gravity
  d[o + P.WIND] = spec.wind
  d[o + P.TURBULENCE] = spec.turbulence

  const color = pick(rng, spec.colors)
  const shade = between(rng, SHADE)
  d[o + P.RED] = Math.min(color[0] * shade, 1)
  d[o + P.GREEN] = Math.min(color[1] * shade, 1)
  d[o + P.BLUE] = Math.min(color[2] * shade, 1)

  d[o + P.SEED] = rng()
  d[o + P.LIFE] = spec.lifetime * between(rng, LIFE_JITTER)
  d[o + P.EFFECT] = effect
  d[o + P.ALPHA] = 1
  return true
}

/** Adds one streamer, coiled up at its launch point. Returns false when the pool is full. */
export function spawnRibbon(
  store: RibbonStore,
  spec: SpawnSpec,
  rng: Rng,
  view: Viewport,
  effect: number,
): boolean {
  const index = store.alloc()
  if (index < 0) return false
  const d = store.data
  const o = index * R.RIBBON_STRIDE
  const n = index * R.RIBBON_NODES * 3

  sampleLaunch(spec, rng, view, RIBBON_SPEED)
  for (let j = 0; j < R.RIBBON_NODES; j++) {
    store.nodes[n + j * 3] = launch.x
    store.nodes[n + j * 3 + 1] = launch.y
    store.nodes[n + j * 3 + 2] = launch.z
  }
  store.velocities[n] = launch.vx
  store.velocities[n + 1] = launch.vy
  store.velocities[n + 2] = launch.vz

  d[o + R.R_SEGMENT] = between(rng, spec.ribbonLength) / (R.RIBBON_NODES - 1)
  d[o + R.R_HALF_WIDTH] = between(rng, spec.ribbonWidth) / 2
  d[o + R.R_TWIST] = rng() * Math.PI * 2
  d[o + R.R_TWIST_RATE] = between(rng, [0.22, 0.5]) * (rng() < 0.5 ? -1 : 1)
  d[o + R.R_TWIST_SPEED] = between(rng, [3, 8]) * spec.spin * (rng() < 0.5 ? -1 : 1)
  d[o + R.R_WEAVE] = rng() * Math.PI * 2
  d[o + R.R_WEAVE_FREQ] = between(rng, [5, 10])
  d[o + R.R_WEAVE_TURN] = between(rng, [2, 5]) * spec.turbulence

  const color = pick(rng, spec.colors)
  d[o + R.R_RED] = color[0]
  d[o + R.R_GREEN] = color[1]
  d[o + R.R_BLUE] = color[2]
  d[o + R.R_MATERIAL] = pick(rng, spec.materials)
  d[o + R.R_SEED] = rng()
  d[o + R.R_LIFE] = spec.lifetime * between(rng, LIFE_JITTER)
  d[o + R.R_EFFECT] = effect
  d[o + R.R_GRAVITY_SCALE] = spec.gravity
  d[o + R.R_DRAG] = spec.drag
  d[o + R.R_WIND] = spec.wind
  d[o + R.R_TURBULENCE] = spec.turbulence
  d[o + R.R_ALPHA] = 1
  return true
}

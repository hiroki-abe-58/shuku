import { parseColor } from './color'
import { materialId } from './materials'
import type { Range } from './math'
import { DEG, clamp, toRange } from './math'
import type { SpawnSpec } from './spawn'
import { palettes } from '../palettes'
import { resolveShape } from '../shapes/registry'
import type { Many, Origin, SpawnOptions, StageOptions } from '../types'

/** A launch volume in stage pixels. */
export interface Area {
  x: Range
  y: Range
  z: Range
}

/** Position and size of the stage in viewport pixels. */
export interface StageRect {
  left: number
  top: number
  width: number
  height: number
}

const SPAWN_DEFAULTS = {
  origin: { x: 0.5, y: 0.6 },
  angle: 90,
  spread: 70,
  velocity: [500, 2100],
  size: [10, 18],
  colors: 'festival',
  shapes: ['rect', 'rect', 'square', 'circle', 'strip'],
  materials: ['paper', 'paper', 'foil'],
  gravity: 1,
  drag: 1,
  wind: 0,
  turbulence: 1,
  spin: 1,
  depth: 0.5,
  lifetime: 10,
  ribbonLength: [200, 340],
  ribbonWidth: [7, 10],
} as const satisfies Required<SpawnOptions>

/** A bare launch speed `v` stands for this fraction of `v` up to `v` itself. */
const SLOWEST = 0.35

const list = <T>(value: Many<T>): readonly T[] =>
  (Array.isArray(value) ? value : [value]) as readonly T[]

const scale = (range: Range, factor: number): Range => [range[0] * factor, range[1] * factor]

const offset = (value: number | Range, origin: number): Range => {
  const [min, max] = toRange(value)
  return [min - origin, max - origin]
}

/** Converts any accepted origin into a launch volume in stage pixels. */
export function resolveOrigin(origin: Origin = SPAWN_DEFAULTS.origin, stage: StageRect): Area {
  if (typeof Element !== 'undefined' && origin instanceof Element) {
    const rect = origin.getBoundingClientRect()
    return resolveOrigin(
      { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 },
      stage,
    )
  }
  if ('clientX' in origin) {
    return { x: offset(origin.clientX, stage.left), y: offset(origin.clientY, stage.top), z: [0, 0] }
  }
  const area = origin as Exclude<Origin, Element>
  if (!('x' in area)) throw new TypeError('shuku: origin must be { x, y }, a pointer event or an element')
  return {
    x: scale(toRange(area.x), stage.width),
    y: scale(toRange(area.y), stage.height),
    z: toRange(area.z ?? 0),
  }
}

/** Applies defaults and converts units. `area` is the already resolved origin. */
export function resolveSpawn(options: SpawnOptions, area: Area): SpawnSpec {
  const o = { ...SPAWN_DEFAULTS, ...definedOnly(options) }
  const colors = typeof o.colors === 'string' ? palettes[o.colors] : o.colors
  if (!colors?.length) throw new TypeError(`shuku: unknown or empty palette "${String(o.colors)}"`)
  const shapes = list(o.shapes)
  const materials = list(o.materials)
  if (!shapes.length || !materials.length) throw new TypeError('shuku: shapes and materials must not be empty')

  return {
    ...area,
    angle: o.angle * DEG,
    spread: clamp(o.spread, 0, 360) * DEG,
    velocity: typeof o.velocity === 'number' ? [o.velocity * SLOWEST, o.velocity] : o.velocity,
    size: toRange(o.size),
    colors: colors.map(parseColor),
    shapes: shapes.map(resolveShape),
    materials: materials.map(materialId),
    gravity: o.gravity,
    drag: Math.max(o.drag, 0),
    wind: o.wind,
    turbulence: Math.max(o.turbulence, 0),
    spin: o.spin,
    depth: clamp(o.depth, 0, 1),
    lifetime: Math.max(o.lifetime, 0.1),
    ribbonLength: toRange(o.ribbonLength),
    ribbonWidth: toRange(o.ribbonWidth),
  }
}

/** Stage options with every default applied. */
export interface StageSettings {
  zIndex: number
  renderer: 'auto' | 'webgl' | 'canvas2d'
  maxPieces: number
  maxRibbons: number
  pixelRatio: number | undefined
  shadows: number
  glints: number
  depthOfField: number
  motionBlur: number
  reducedMotion: 'respect' | 'ignore'
  seed: number | undefined
}

const level = (value: boolean | number | undefined, fallback: number): number =>
  value === undefined || value === true ? fallback : value === false ? 0 : Math.max(value, 0)

export function resolveStage(options: StageOptions): StageSettings {
  return {
    zIndex: options.zIndex ?? 2147483000,
    renderer: options.renderer ?? 'auto',
    maxPieces: Math.max(1, Math.floor(options.maxPieces ?? 4000)),
    maxRibbons: Math.max(1, Math.floor(options.maxRibbons ?? 160)),
    pixelRatio: options.pixelRatio,
    shadows: level(options.shadows, 0.22),
    glints: level(options.glints, 1),
    depthOfField: level(options.depthOfField, 1),
    motionBlur: level(options.motionBlur, 1),
    reducedMotion: options.reducedMotion ?? 'respect',
    seed: options.seed,
  }
}

/** Drops `undefined` entries so that `{ spread: undefined }` does not erase a default. */
export function definedOnly<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as Partial<T>
}

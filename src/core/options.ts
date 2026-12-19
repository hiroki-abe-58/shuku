import { GRAVITY } from './air'
import type { Rgb } from './color'
import { parseColor } from './color'
import type { FloaterSpec } from './floaters'
import { FLOATER_LOOKS, FLOATER_SWAY, SHAPE_LOOK } from './floaters'
import type { Area } from './launch'
import { materialId } from './materials'
import type { Range } from './math'
import { DEG, clamp, toRange } from './math'
import type { Capacity } from './scene'
import type { SparkKind } from './sparks'
import { PATTERNS, SPARK_DRAG, SPARK_LOOKS } from './sparks'
import type { SpawnSpec } from './spawn'
import type { PaletteName } from '../palettes'
import { palettes } from '../palettes'
import { resolveShape } from '../shapes/registry'
import type {
  FloaterKind,
  FloatersOptions,
  Many,
  Origin,
  SparkOptions,
  SpawnOptions,
  StageOptions,
} from '../types'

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
  size: [12, 22],
  colors: 'festival',
  shapes: ['torn', 'torn', 'torn', 'sliver'],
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

const toSpeed = (value: number | Range): Range =>
  typeof value === 'number' ? [value * SLOWEST, value] : value

function parsePalette(colors: PaletteName | readonly string[]): readonly Rgb[] {
  const entries: readonly string[] | undefined = typeof colors === 'string' ? palettes[colors] : colors
  if (!entries?.length) throw new TypeError(`shuku: unknown or empty palette "${String(colors)}"`)
  return entries.map(parseColor)
}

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
  const shapes = list(o.shapes)
  const materials = list(o.materials)
  if (!shapes.length || !materials.length) throw new TypeError('shuku: shapes and materials must not be empty')

  return {
    ...area,
    angle: o.angle * DEG,
    spread: clamp(o.spread, 0, 360) * DEG,
    velocity: toSpeed(o.velocity),
    size: toRange(o.size),
    colors: parsePalette(o.colors),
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

/** A bare burn time or lifetime `t` stands for anything this far either side of it. */
const LIFE_JITTER: Range = [0.85, 1.15]

const toLifetime = (value: number | Range): Range =>
  typeof value === 'number' ? scale(LIFE_JITTER, value) : value

type SparkDefaults = Required<Omit<SparkOptions, 'colors' | 'trail' | 'then'>> & Pick<SparkOptions, 'colors'>

const SPARK_DEFAULTS: SparkDefaults = {
  angle: 90,
  spread: 360,
  pattern: 'cone',
  velocity: [120, 520],
  inherit: 0.15,
  colors: 'hanabi',
  size: [2.5, 4],
  lifetime: [0.8, 1.4],
  gravity: 0.12,
  drag: 1,
  wind: 0,
  depth: 0.6,
  look: 'spark',
  glow: 1,
  twinkle: 0,
  streak: 0.035,
  fade: 0.5,
  grow: 1,
}

/** A child keeps the colour of its parent and is aimed along its flight. */
const SPLIT_DEFAULTS: SparkDefaults = { ...SPARK_DEFAULTS, angle: 0, colors: undefined }

/** An ember is small, slow and brief, and hangs where it was dropped. */
const TRAIL_DEFAULTS: SparkDefaults = {
  ...SPLIT_DEFAULTS,
  velocity: [0, 26],
  size: [1.3, 2.2],
  lifetime: [0.25, 0.6],
  drag: 1.6,
  glow: 0.75,
  streak: 0,
  fade: 0.9,
}

const TRAIL_RATE = 40
const SPLIT_COUNT = 12

function sparkKind(options: SparkOptions, defaults: SparkDefaults): SparkKind {
  const o = { ...defaults, ...definedOnly(options) }
  const look = SPARK_LOOKS.indexOf(o.look)
  if (look < 0) throw new TypeError(`shuku: unknown spark look "${o.look}"`)
  if (o.pattern !== 'cone' && !(o.pattern in PATTERNS)) throw new TypeError(`shuku: unknown spark pattern "${o.pattern}"`)
  const [fadeIn, fadeOut] = typeof o.fade === 'number' ? [0, o.fade] : o.fade

  return {
    angle: o.angle * DEG,
    spread: clamp(o.spread, 0, 360) * DEG,
    pattern: o.pattern === 'cone' ? null : PATTERNS[o.pattern],
    velocity: toSpeed(o.velocity),
    inherit: o.inherit,
    depth: clamp(o.depth, 0, 1),
    colors: o.colors === undefined ? null : parsePalette(o.colors),
    size: toRange(o.size),
    lifetime: toLifetime(o.lifetime),
    gravity: o.gravity * GRAVITY,
    drag: Math.max(o.drag, 0) * SPARK_DRAG,
    wind: o.wind,
    look,
    glow: Math.max(o.glow, 0),
    twinkle: clamp(o.twinkle, 0, 1),
    streak: Math.max(o.streak, 0),
    fadeIn: clamp(fadeIn, 0, 1),
    fadeOut: clamp(fadeOut, 0, 1),
    grow: Math.max(o.grow, 0),
    trail: options.trail
      ? { kind: sparkKind(options.trail, TRAIL_DEFAULTS), rate: Math.max(options.trail.rate ?? TRAIL_RATE, 0) }
      : null,
    splits: (options.then === undefined ? [] : list(options.then)).map((split) => ({
      kind: sparkKind(split, SPLIT_DEFAULTS),
      count: Math.max(Math.floor(split.count ?? SPLIT_COUNT), 0),
    })),
  }
}

/** Applies defaults and converts units, all the way down through `trail` and `then`. */
export const resolveSparks = (options: SparkOptions): SparkKind => sparkKind(options, SPARK_DEFAULTS)

const FLOATER_DEFAULTS = {
  kind: 'balloon',
  shapes: 'heart',
  size: [46, 74],
  colors: 'festival',
  rise: [70, 130],
  angle: 90,
  spread: 40,
  velocity: 0,
  depth: 0.5,
  wind: 0,
  turbulence: 1,
  sway: 1,
  lifetime: 30,
} as const satisfies Required<Omit<FloatersOptions, 'origin' | 'count' | 'rate' | 'duration'>>

/** Applies defaults and converts units. `area` is the already resolved origin. */
export function resolveFloaters(options: FloatersOptions, area: Area): FloaterSpec {
  const o = { ...FLOATER_DEFAULTS, ...definedOnly(options) }
  const looks = list<FloaterKind>(o.kind).map((kind) => {
    const look = FLOATER_LOOKS.indexOf(kind)
    if (look < 0) throw new TypeError(`shuku: unknown floater kind "${kind}"`)
    return look
  })
  const shapes = list<string>(o.shapes)
  if (!looks.length || !shapes.length) throw new TypeError('shuku: kind and shapes must not be empty')

  return {
    ...area,
    angle: o.angle * DEG,
    spread: clamp(o.spread, 0, 360) * DEG,
    velocity: toSpeed(o.velocity),
    depth: clamp(o.depth, 0, 1),
    looks,
    // A shape costs a tile, so only a stream that draws shapes resolves them.
    shapes: looks.includes(SHAPE_LOOK) ? shapes.map(resolveShape) : [],
    size: toRange(o.size),
    colors: parsePalette(o.colors),
    rise: toRange(o.rise),
    wind: o.wind,
    turbulence: Math.max(o.turbulence, 0),
    sway: o.sway * FLOATER_SWAY,
    lifetime: toLifetime(o.lifetime),
  }
}

/** Stage options with every default applied. */
export interface StageSettings extends Capacity {
  zIndex: number
  renderer: 'auto' | 'webgl' | 'canvas2d'
  pixelRatio: number | undefined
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
    maxSparks: Math.max(1, Math.floor(options.maxSparks ?? 12000)),
    maxFloaters: Math.max(1, Math.floor(options.maxFloaters ?? 240)),
    pixelRatio: options.pixelRatio,
    glints: level(options.glints, 1),
    depthOfField: level(options.depthOfField, 1),
    motionBlur: level(options.motionBlur, 1),
    reducedMotion: options.reducedMotion ?? 'respect',
    seed: options.seed,
  }
}

/**
 * How many to launch at once: the `count` asked for, or else `fallback`, or
 * none when a `rate` was given, a rate of zero included.
 */
export const countAtOnce = (options: { count?: number; rate?: number }, fallback: number): number =>
  Math.floor(options.count ?? (options.rate === undefined ? fallback : 0))

/** Drops `undefined` entries so that `{ spread: undefined }` does not erase a default. */
export function definedOnly<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as Partial<T>
}

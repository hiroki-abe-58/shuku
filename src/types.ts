import type { Range } from './core/math'
import type { PaletteName } from './palettes'

export type { Range, PaletteName }

/** A single value or a list to pick from at random. Repeat an entry to weight it. */
export type Many<T> = T | readonly T[]

/**
 * How a piece catches the light.
 *
 * - `paper` matte tissue that glows when back-lit
 * - `foil` mirror-like mylar with a paler reverse
 * - `holo` holographic film that shifts through the spectrum as it turns
 * - `glitter` coarse sparkle that twinkles facet by facet
 */
export type MaterialName = 'paper' | 'foil' | 'holo' | 'glitter'

/**
 * `torn` and `sliver` are scraps and strips torn by hand: ragged, with bare
 * paper showing along the tears, and cut differently from one piece to the
 * next. The rest are clean geometric cuts.
 */
export type BuiltinShape =
  | 'torn'
  | 'sliver'
  | 'rect'
  | 'square'
  | 'strip'
  | 'circle'
  | 'triangle'
  | 'diamond'
  | 'star'
  | 'heart'
  | 'petal'

/**
 * A built-in shape, a name registered with `defineShape`, or any other string,
 * which is drawn as text: `'🎉'` just works.
 */
export type ShapeName = BuiltinShape | (string & {})

/**
 * A point, or with ranges a line or box, on the stage. `x` and `y` are
 * fractions of the stage (`0..1`, top-left origin) and say where the point
 * appears on screen, whatever its depth; `z` is that depth in pixels, positive
 * towards the viewer.
 */
export interface OriginArea {
  x: number | Range
  y: number | Range
  z?: number | Range
}

/** Viewport pixels. Pointer and mouse events fit this as they are. */
export interface ClientPoint {
  clientX: number
  clientY: number
}

/** Where pieces are launched from. An element launches from its centre. */
export type Origin = OriginArea | ClientPoint | Element

/** How the pieces of one burst (or one emitter) look and move. */
export interface SpawnOptions {
  /** Launch position. Default `{ x: 0.5, y: 0.6 }`. */
  origin?: Origin
  /** Launch direction in degrees: 90 is straight up, 0 is right. Default `90`. */
  angle?: number
  /** Width of the launch cone in degrees. `360` bursts in every direction. Default `70`. */
  spread?: number
  /** Launch speed in px/s. A single number `v` means `[0.35 * v, v]`. Default `[500, 2100]`. */
  velocity?: number | Range
  /** Long edge of a piece in px. Default `[12, 22]`. */
  size?: number | Range
  /** A palette name or a list of CSS colours. Default `'festival'`. */
  colors?: PaletteName | readonly string[]
  /** Default `['torn', 'torn', 'torn', 'sliver']`. */
  shapes?: Many<ShapeName>
  /** Default `['paper', 'paper', 'foil']`. */
  materials?: Many<MaterialName>
  /** Gravity multiplier. Default `1`. */
  gravity?: number
  /** Air resistance multiplier: higher floats longer and travels less far. Default `1`. */
  drag?: number
  /** Steady horizontal wind in px/s, positive blowing right. Default `0`. */
  wind?: number
  /** Strength of gusts and flutter noise. Default `1`. */
  turbulence?: number
  /** Tumble speed multiplier. Default `1`. */
  spin?: number
  /** How far the launch cone opens towards and away from the viewer, `0..1`. Default `0.5`. */
  depth?: number
  /** Seconds before a piece fades out, if it has not left the stage first. Default `10`. */
  lifetime?: number
  /** Streamer length in px. Default `[200, 340]`. */
  ribbonLength?: number | Range
  /** Streamer width in px. Default `[7, 10]`. */
  ribbonWidth?: number | Range
}

export interface BurstOptions extends SpawnOptions {
  /** Number of pieces. Default `140`. */
  count?: number
  /** Number of streamers. Default `0`. */
  ribbons?: number
}

export interface EmitOptions extends SpawnOptions {
  /** Pieces per second. Default `60`. */
  rate?: number
  /** Streamers per second. Default `0`. */
  ribbonRate?: number
  /** Seconds to keep emitting. `Infinity` runs until `stop()`. Default `3`. */
  duration?: number
}

export interface StageOptions {
  /**
   * Where to draw. Omit for a full-viewport overlay; pass an element to cover
   * it, or a canvas to draw into it directly.
   */
  target?: HTMLElement
  /** z-index of the overlay canvas. Default `2147483000`. */
  zIndex?: number
  /** `'auto'` uses WebGL2 and falls back to Canvas 2D. Default `'auto'`. */
  renderer?: 'auto' | 'webgl' | 'canvas2d'
  /** Upper bound on live pieces; further spawns are dropped. Default `4000`. */
  maxPieces?: number
  /** Upper bound on live streamers. Default `160`. */
  maxRibbons?: number
  /** Backing-store scale. Default `min(devicePixelRatio, 2)`. */
  pixelRatio?: number
  /** Lens flares where foil catches the light: intensity, or `false`. Default `1`. */
  glints?: boolean | number
  /** Blur of pieces in front of or behind the focal plane, or `false`. Default `1`. */
  depthOfField?: boolean | number
  /** Streaking of fast pieces, or `false`. Default `1`. */
  motionBlur?: boolean | number
  /** `'respect'` skips effects for users who prefer reduced motion. Default `'respect'`. */
  reducedMotion?: 'respect' | 'ignore'
  /** Seed for reproducible effects. Default: random. */
  seed?: number
}

/** What a choreography uses to launch things. Everything it launches forms one effect. */
export interface Composer {
  /** Launches pieces and streamers at once. */
  burst(options?: BurstOptions): void
  /** Launches a steady stream. */
  emit(options?: EmitOptions): void
  /** Runs `step` after `seconds` of stage time, which stands still while the stage is paused. */
  after(seconds: number, step: () => void): void
  /** The stage's random source, in `[0, 1)`. Seeded when the stage is. */
  random(): number
  /** Stage size in CSS pixels. */
  readonly width: number
  readonly height: number
}

/**
 * A recipe for an effect: bursts, streams and the timing between them.
 * Run it with `stage.play`.
 */
export type Choreography = (fx: Composer) => void

/** Returned by everything that starts an effect. */
export interface Handle {
  /** Stops launching new pieces. Those already in the air finish their fall. */
  stop(): void
  /** Resolves once every piece of the effect is gone. */
  readonly done: Promise<void>
}

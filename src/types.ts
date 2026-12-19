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

/**
 * How the sparks of one burst are arranged. `cone` fills the launch cone
 * evenly, which at `spread: 360` is a ball. The others trace an outline, the
 * way a pattern shell draws a picture in the sky.
 */
export type SparkPattern = 'cone' | 'ring' | 'heart' | 'star'

/**
 * What a spark is drawn as.
 *
 * - `spark` a point of light that streaks as it moves
 * - `star` a four-pointed glint
 * - `ring` a hollow circle, as for a shock wave
 */
export type SparkLook = 'spark' | 'star' | 'ring'

/** How sparks of one kind fly and shine. */
export interface SparkOptions {
  /**
   * Launch direction in degrees: 90 is straight up, 0 is right. In `trail` and
   * `then` it is measured from the way the parent is flying, so 0 is straight
   * on. Default `90`, and `0` in `trail` and `then`.
   */
  angle?: number
  /** Width of the launch cone in degrees. Default `360`: every direction. */
  spread?: number
  /** Default `'cone'`. */
  pattern?: SparkPattern
  /** Launch speed in px/s. A single number `v` means `[0.35 * v, v]`. Default `[120, 520]`. */
  velocity?: number | Range
  /** In `trail` and `then`: the share of its parent's velocity a spark keeps. Default `0.15`. */
  inherit?: number
  /**
   * A palette name or a list of CSS colours. Default `'hanabi'`; in `trail`
   * and `then` the default is the colour of the parent.
   */
  colors?: PaletteName | readonly string[]
  /**
   * Diameter in px: of the bright core of a `spark`, which glows well beyond
   * it, or of a whole `star` or `ring`. Default `[2.5, 4]`.
   */
  size?: number | Range
  /** Seconds a spark burns. A single number is varied by 15 % either way. Default `[0.8, 1.4]`. */
  lifetime?: number | Range
  /** Gravity multiplier. Sparks are light: the default is `0.12`. */
  gravity?: number
  /** Air resistance multiplier: higher stops a spark sooner. Default `1`. */
  drag?: number
  /** Steady horizontal wind in px/s. Default `0`. */
  wind?: number
  /** How far the launch cone opens towards and away from the viewer, `0..1`. Default `0.6`. */
  depth?: number
  /** Default `'spark'`. */
  look?: SparkLook
  /** Brightness. Default `1`. */
  glow?: number
  /** How strongly a spark flickers, `0..1`. Default `0`. */
  twinkle?: number
  /** Seconds of travel a spark is smeared over, like a long exposure. Default `0.035`. */
  streak?: number
  /**
   * The share of its life a spark spends fading out, or `[in, out]` to fade in
   * as well. Default `0.5`.
   */
  fade?: number | readonly [fadeIn: number, fadeOut: number]
  /** Size at the end of its life, relative to the start. Default `1`. */
  grow?: number
  /** Sparks shed along the way. */
  trail?: TrailOptions
  /** What a spark bursts into when it burns out: one burst, or several at once. */
  then?: Many<SplitOptions>
}

export interface TrailOptions extends SparkOptions {
  /** Sparks shed per second. Default `40`. */
  rate?: number
}

export interface SplitOptions extends SparkOptions {
  /** Number of sparks. Default `12`. */
  count?: number
}

/** Sparks launched at once (`count`), as a stream (`rate`), or both. */
export interface SparksOptions extends SparkOptions {
  /** Launch position. Default `{ x: 0.5, y: 0.5 }`. */
  origin?: Origin
  /** Number of sparks launched at once. Default `60`, or `0` when a `rate` is given. */
  count?: number
  /** Sparks per second. Default `0`. */
  rate?: number
  /** Seconds the stream lasts. `Infinity` runs until `stop()`. Default `3`. */
  duration?: number
}

/**
 * A thing lighter than air.
 *
 * - `balloon` glossy latex, trailing a string
 * - `bubble` a soap bubble that shimmers, wobbles and pops
 * - `lantern` a paper sky lantern, lit from inside
 * - `shape` any shape or emoji, facing the viewer as it rises
 */
export type FloaterKind = 'balloon' | 'bubble' | 'lantern' | 'shape'

/** Things that float, released at once (`count`), as a stream (`rate`), or both. */
export interface FloatersOptions {
  /** Where they start. Default `{ x: [0.06, 0.94], y: 1.12 }`: just below the stage. */
  origin?: Origin
  /** Default `'balloon'`. */
  kind?: Many<FloaterKind>
  /** What a `shape` is: as for confetti, names from `defineShape`, text and emoji work too. Default `'heart'`. */
  shapes?: Many<ShapeName>
  /** Number released at once. Default `12`, or `0` when a `rate` is given. */
  count?: number
  /** Number released per second. Default `0`. */
  rate?: number
  /** Seconds the stream lasts. `Infinity` runs until `stop()`. Default `3`. */
  duration?: number
  /** Width in px. Default `[46, 74]`. */
  size?: number | Range
  /** A palette name or a list of CSS colours. Default `'festival'`. */
  colors?: PaletteName | readonly string[]
  /** Speed in px/s at which it rises once the air has taken it. Default `[70, 130]`. */
  rise?: number | Range
  /** Direction of the push it is released with, in degrees. Default `90`. */
  angle?: number
  /** Width of the cone of that push in degrees. Default `40`. */
  spread?: number
  /** Speed of that push in px/s. A single number `v` means `[0.35 * v, v]`. Default `0`. */
  velocity?: number | Range
  /** How far the push opens towards and away from the viewer, `0..1`. Default `0.5`. */
  depth?: number
  /** Steady horizontal wind in px/s. Default `0`. */
  wind?: number
  /** Strength of the gusts that carry it. Default `1`. */
  turbulence?: number
  /** How far it weaves from side to side on its own. Default `1`. */
  sway?: number
  /**
   * Seconds before it goes, if it has not left the stage first: a bubble pops
   * and the others fade. A single number is varied by 15 % either way. Default `30`.
   */
  lifetime?: number | Range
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
  /** Upper bound on live sparks, the embers of their trails included. Default `12000`. */
  maxSparks?: number
  /** Upper bound on live balloons, bubbles, lanterns and floating shapes. Default `240`. */
  maxFloaters?: number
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
  /** Launches sparks: points of light that can shed trails and burst again. */
  sparks(options?: SparksOptions): void
  /** Releases things that float: balloons, bubbles, lanterns or shapes. */
  floaters(options?: FloatersOptions): void
  /**
   * Darkens the page behind the stage, `0..1`, for as long as this effect
   * lasts, so that light shows against it. The darkest wish on a stage wins.
   */
  dim(amount: number): void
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

import { GRAVITY } from '../core/air'
import { SPARK_DRAG } from '../core/sparks'
import type { PaletteName } from '../palettes'
import type { Choreography, Origin, Range, SparksOptions } from '../types'
import { repeat, within } from './compose'

type Colors = PaletteName | readonly string[]

const scaled = (range: Range, factor: number): Range => [range[0] * factor, range[1] * factor]

/**
 * The point of fire at the heart of a senko or a sparkler is one spark that
 * lasts as long as the whole burn, so the burn has to end.
 */
function mustEnd(preset: string, duration: number): void {
  if (!Number.isFinite(duration)) throw new TypeError(`shuku: ${preset} needs a finite duration`)
}

export interface SenkoOptions {
  /** Where the bead hangs. Default `{ x: 0.5, y: 0.42 }`. */
  origin?: Origin
  /** Size of the whole thing. Default `1`. */
  scale?: number
  /** Seconds from lighting it to the bead dropping, which must be finite. Default `8`. */
  duration?: number
  /** Default `'hinoko'`. */
  colors?: Colors
  /** How far the page is darkened around it, `0..1`. Default `0.6`. */
  dim?: number
}

/**
 * 線香花火: the smallest Japanese firework. A bead of molten light hangs still
 * and throws off sparks that fork like pine needles, then droop like willow,
 * then scatter and go out.
 */
export const senko =
  ({ origin = { x: 0.5, y: 0.42 }, scale = 1, duration = 8, colors = 'hinoko', dim = 0.6 }: SenkoOptions = {}): Choreography =>
  (fx) => {
    mustEnd('senko', duration)
    fx.dim(dim)
    /** A stream of sparks from the bead, over a share of the whole burn. */
    const stage = (from: number, to: number, sparks: SparksOptions): void =>
      fx.after(from * duration, () =>
        fx.sparks({ origin, colors, size: [1.2, 1.8], gravity: 0.04, drag: 0.4, depth: 0.35, ...sparks, duration: (to - from) * duration }),
      )

    // 玉: the bead, which falls off at the end.
    fx.sparks({
      origin,
      count: 1,
      velocity: 0,
      colors: ['#ff9a3c'],
      size: 13 * scale,
      lifetime: [duration, duration],
      gravity: 0,
      drag: 0,
      twinkle: 0.2,
      fade: [0.08, 0],
      then: { count: 1, velocity: 0, inherit: 0, size: 11 * scale, lifetime: [0.5, 0.7], gravity: 0.9, drag: 0, fade: 0.9 },
    })

    // 牡丹: a few fat sparks to begin with, each forking once.
    stage(0.04, 0.3, {
      rate: 24,
      velocity: scaled([420, 840], scale),
      lifetime: [0.12, 0.2],
      streak: 0.05,
      then: { count: 3, spread: 100, velocity: scaled([340, 680], scale), inherit: 0.4, lifetime: [0.08, 0.16], streak: 0.05 },
    })

    // 松葉: pine needles. The burn at its height, every spark forking twice.
    stage(0.24, 0.66, {
      rate: 110,
      velocity: scaled([700, 1400], scale),
      lifetime: [0.07, 0.13],
      streak: 0.045,
      then: {
        count: 3,
        spread: 130,
        velocity: scaled([580, 1100], scale),
        inherit: 0.2,
        lifetime: [0.06, 0.11],
        streak: 0.045,
        then: { count: 2, spread: 110, velocity: scaled([400, 760], scale), inherit: 0.2, lifetime: [0.05, 0.09], streak: 0.045 },
      },
    })

    // 柳: willow. Fewer and longer, bending under their own weight.
    stage(0.6, 0.86, {
      rate: 34,
      velocity: scaled([300, 640], scale),
      lifetime: [0.35, 0.6],
      gravity: 0.5,
      drag: 0.6,
      streak: 0.09,
    })

    // 散り菊: the last of it, scattered like chrysanthemum petals.
    stage(0.82, 0.97, {
      rate: 22,
      velocity: scaled([170, 420], scale),
      lifetime: [0.12, 0.24],
      glow: 0.8,
      streak: 0.05,
    })
  }

export interface SparklerOptions {
  /** Where it burns. Default `{ x: 0.5, y: 0.5 }`. */
  origin?: Origin
  /** Size of the whole thing. Default `1`. */
  scale?: number
  /** Seconds it burns, which must be finite. Default `3`. */
  duration?: number
  /** Default `'hinoko'`. */
  colors?: Colors
  /** How far the page is darkened around it, `0..1`. Default `0.5`. */
  dim?: number
}

/** 手持ち花火: a sparkler. A hard white point that spits crackling sparks. */
export const sparkler =
  ({ origin = { x: 0.5, y: 0.5 }, scale = 1, duration = 3, colors = 'hinoko', dim = 0.5 }: SparklerOptions = {}): Choreography =>
  (fx) => {
    mustEnd('sparkler', duration)
    fx.dim(dim)
    const flying: SparksOptions = {
      origin,
      duration,
      colors,
      velocity: scaled([320, 1250], scale),
      size: [1.4, 2.4],
      lifetime: [0.2, 0.55],
      gravity: 0.35,
      drag: 1.4,
      twinkle: 0.25,
      streak: 0.04,
    }

    fx.sparks({
      origin,
      count: 1,
      velocity: 0,
      look: 'star',
      colors: ['#fff6e0'],
      size: 120 * scale,
      lifetime: [duration, duration],
      gravity: 0,
      drag: 0,
      twinkle: 0.4,
      fade: [0.04, 0.08],
    })
    fx.sparks({ ...flying, rate: 240 })
    // Some of them break up with a crackle.
    fx.sparks({
      ...flying,
      rate: 70,
      then: { count: 4, velocity: scaled([110, 320], scale), size: [1.1, 1.7], lifetime: [0.08, 0.2], twinkle: 1 },
    })
  }

export interface PyroOptions {
  /** Number of jets along the bottom of the stage. Default `3`. */
  jets?: number
  /** Seconds they burn. Default `2.6`. */
  duration?: number
  /** Default `'hinoko'`. */
  colors?: Colors
  /** How far the page is darkened behind them, `0..1`. Default `0.5`. */
  dim?: number
}

/** 噴出花火: stage pyrotechnics. Jets of sparks shoot up from the floor and fall back. */
export const pyro =
  ({ jets = 3, duration = 2.6, colors = 'hinoko', dim = 0.5 }: PyroOptions = {}): Choreography =>
  (fx) => {
    fx.dim(dim)
    for (let jet = 0; jet < jets; jet++) {
      fx.sparks({
        origin: { x: 0.12 + (0.76 * (jet + 0.5)) / jets, y: 1 },
        rate: 320,
        duration,
        colors,
        spread: 16,
        velocity: [fx.height * 1.2, fx.height * 2.1],
        size: [1.6, 2.6],
        lifetime: [0.9, 1.5],
        gravity: 0.95,
        drag: 0.55,
        depth: 0.5,
        twinkle: 0.35,
        fade: 0.45,
      })
    }
  }

export interface NiagaraOptions {
  /** Seconds the fall lasts. Default `5`. */
  duration?: number
  /** Default `'hinoko'`. */
  colors?: Colors
  /** How far the page is darkened behind it, `0..1`. Default `0.6`. */
  dim?: number
}

/** The wire the fire hangs from: its ends, and how far down the stage it is strung. */
const WIRE: Range = [0.06, 0.94]
const WIRE_HEIGHT = 0.14
/** Stage px between one strand of the fall and the next. */
const STRAND_GAP = 24
/** How fast the fire falls once the air has slowed it, in stage heights per second. */
const FALL_SPEED = 0.3

/**
 * ナイアガラ: a waterfall of fire. Sparks pour off a wire strung across the
 * top of the stage, strand beside strand.
 */
export const niagara =
  ({ duration = 5, colors = 'hinoko', dim = 0.6 }: NiagaraOptions = {}): Choreography =>
  (fx) => {
    fx.dim(dim)
    const strands = Math.max(1, Math.round((fx.width * (WIRE[1] - WIRE[0])) / STRAND_GAP))
    for (let strand = 0; strand < strands; strand++) {
      fx.sparks({
        origin: { x: WIRE[0] + ((WIRE[1] - WIRE[0]) * (strand + 0.5)) / strands, y: WIRE_HEIGHT },
        rate: 30,
        duration,
        colors,
        angle: 270,
        spread: 40,
        velocity: [30, 150],
        size: [1.3, 2.2],
        lifetime: [1.9, 3],
        // Falling at a steady speed that takes it most of the way down the stage.
        gravity: (fx.height * FALL_SPEED * SPARK_DRAG) / GRAVITY,
        depth: 0.2,
        twinkle: 0.55,
        streak: 0.05,
        fade: 0.35,
      })
    }
  }

export interface CometsOptions {
  /** Number of shooting stars. Default `6`. */
  count?: number
  /** Default: white, pale blue and pale gold. */
  colors?: Colors
  /** How far the page is darkened behind them, `0..1`. Default `0.6`. */
  dim?: number
}

/** 流れ星: shooting stars. Bright heads cross the sky, shedding glitter. */
export const comets =
  ({ count = 6, colors = ['#ffffff', '#cfe6ff', '#ffe9b8'], dim = 0.6 }: CometsOptions = {}): Choreography =>
  (fx) => {
    fx.dim(dim)
    repeat(fx, count, 0.32, () => {
      // They all fall the same way, a little apart: left to right, or right to left.
      const leftward = fx.random() < 0.5
      const fall = within(fx, 18, 38)
      const speed = fx.width * within(fx, 0.7, 1.1)
      fx.sparks({
        origin: { x: leftward ? within(fx, 0.35, 1) : within(fx, 0, 0.65), y: within(fx, -0.05, 0.3), z: within(fx, -300, 60) },
        count: 1,
        colors,
        angle: leftward ? 180 + fall : -fall,
        spread: 0,
        velocity: [speed, speed],
        size: [3.6, 5],
        lifetime: [0.8, 1.2],
        gravity: 0.03,
        drag: 0.15,
        glow: 1.6,
        streak: 0.12,
        fade: [0.1, 0.5],
        trail: { rate: 170, velocity: [0, 30], lifetime: [0.35, 0.9], size: [1.1, 2], gravity: 0.05, twinkle: 0.7 },
      })
    })
  }

export interface KirakiraOptions {
  /** Where the glints appear. Default: all over the stage. */
  origin?: Origin
  /**
   * How far, in px, the glints spread from where they start. Default `0`, or
   * `140` when an `origin` is given, so that they ring an element or a click.
   */
  radius?: number
  /** Glints per second. Default `36`. */
  rate?: number
  /** Seconds they keep coming. Default `3`. */
  duration?: number
  /** Width of a glint in px. Default `[16, 44]`. */
  size?: number | Range
  /** Default: golds deep enough to show on a white page. */
  colors?: Colors
  /** How far the page is darkened behind them, `0..1`. Default `0`. */
  dim?: number
}

/** The drag that brings a glint to rest where it is to shine, in multiples of the usual. */
const KIRAKIRA_DRAG = 4

/** きらきら: glints. Four-pointed stars wink on and off, all over the stage or around one spot. */
export const kirakira =
  ({
    origin,
    radius = origin === undefined ? 0 : 140,
    rate = 36,
    duration = 3,
    size = [16, 44],
    colors = ['#ffb300', '#ffc933', '#ff9d1a', '#ffd966'],
    dim = 0,
  }: KirakiraOptions = {}): Choreography =>
  (fx) => {
    fx.dim(dim)
    fx.sparks({
      origin: origin ?? { x: [0.05, 0.95], y: [0.08, 0.92], z: [-200, 150] },
      rate,
      duration,
      look: 'star',
      colors,
      size,
      // Seen from the front a ball of them is crowded in the middle, so none starts slowly.
      velocity: [radius * SPARK_DRAG * KIRAKIRA_DRAG * 0.4, radius * SPARK_DRAG * KIRAKIRA_DRAG],
      lifetime: [0.5, 1.1],
      gravity: 0,
      drag: KIRAKIRA_DRAG,
      glow: 1.3,
      fade: [0.45, 0.55],
    })
  }

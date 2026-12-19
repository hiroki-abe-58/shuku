import { GRAVITY } from '../core/air'
import { perspectiveScale } from '../core/camera'
import { DEG } from '../core/math'
import type { Range } from '../core/math'
import { SPARK_DRAG } from '../core/sparks'
import type { PaletteName } from '../palettes'
import { palettes } from '../palettes'
import type { Choreography, Many, Origin, SplitOptions } from '../types'
import { anyOf, repeat, within } from './compose'

/**
 * A kind of shell, by the name Japanese fireworks makers give it.
 *
 * - `kiku` 菊 chrysanthemum: stars that draw gold tails and change colour at the tips
 * - `botan` 牡丹 peony: a clean ball of colour around a core
 * - `yanagi` 柳 willow: long gold tails that droop and hang
 * - `yashi` 椰子 palm: a few thick arms
 * - `senrin` 千輪 thousand wheels: a cluster of small flowers that open a moment later
 * - `dosei` 土星 Saturn: a ball inside a ring
 * - `heart` a heart, drawn in stars
 * - `tenmetsu` 点滅 a slow fall of blinking silver
 */
export type HanabiStyle = 'kiku' | 'botan' | 'yanagi' | 'yashi' | 'senrin' | 'dosei' | 'heart' | 'tenmetsu'

export interface HanabiOptions {
  /** Number of shells. Default `7`. */
  shells?: number
  /** Which kinds of shell to fire. Default: all of them. */
  styles?: Many<HanabiStyle>
  /** A palette name or a list of CSS colours for the stars. Default `'hanabi'`. */
  colors?: PaletteName | readonly string[]
  /**
   * Where the shells burst. Default: each is fired from below the stage and
   * bursts high up, somewhere of its own.
   */
  origin?: Origin
  /** Seconds between shells. Default `0.5`. */
  interval?: number
  /** How far the page is darkened behind the show, `0..1`. Default `0.7`. */
  dim?: number
}

/** What a style is given to build its burst from. */
interface Shell {
  /** How far the burst opens, in px. */
  reach: number
  palette: readonly string[]
  main: string
  accent: string
}

const GOLD = ['#ffd27a', '#ffbe55']
const WHITE = '#fff6e0'
const SILVER = [WHITE, '#dfe9ff']

/** Launch speeds that carry a star `reach` px out: all much alike, so the burst is a hollow ball. */
const shell = (reach: number): Range => [reach * SPARK_DRAG * 0.94, reach * SPARK_DRAG]
/** Speeds from `inner` to 1 of the way to `reach`, so the burst is filled. */
const ball = (reach: number, inner: number): Range => [reach * SPARK_DRAG * inner, reach * SPARK_DRAG]

const STYLES: Readonly<Record<HanabiStyle, (shell: Shell) => SplitOptions[]>> = {
  kiku: ({ reach, main, accent }) => [
    {
      count: 96,
      velocity: shell(reach),
      colors: GOLD,
      size: [2.8, 3.6],
      lifetime: [0.95, 1.1],
      fade: 0,
      trail: { rate: 52, lifetime: [0.35, 0.8], glow: 0.6 },
      // The tips turn colour all at once.
      then: { count: 1, velocity: 0, inherit: 1, colors: [main], lifetime: [0.7, 0.95], glow: 1.3 },
    },
    { count: 36, velocity: shell(reach * 0.42), colors: [accent], lifetime: [1.2, 1.5], glow: 1.2 },
  ],

  botan: ({ reach, main, accent }) => [
    {
      count: 110,
      velocity: shell(reach),
      colors: [main],
      size: [4, 5.2],
      lifetime: [1.5, 1.9],
      glow: 1.5,
      fade: 0.3,
      // Each star ends in a crackle.
      then: { count: 2, velocity: [20, 80], colors: [WHITE], size: [1.4, 2.2], lifetime: [0.12, 0.32], twinkle: 1 },
    },
    { count: 40, velocity: shell(reach * 0.48), colors: [accent], size: [3.4, 4.2], lifetime: [1.3, 1.6], glow: 1.3 },
  ],

  yanagi: ({ reach }) => [
    {
      count: 64,
      velocity: ball(reach * 0.95, 0.55),
      colors: GOLD,
      size: [2.5, 3.1],
      lifetime: [2.6, 3.4],
      gravity: 0.2,
      drag: 1.25,
      glow: 0.9,
      fade: 0.6,
      trail: { rate: 44, lifetime: [0.7, 1.3], size: [1.2, 1.9], gravity: 0.06, twinkle: 0.6 },
    },
  ],

  yashi: ({ reach, main }) => [
    {
      count: 12,
      velocity: shell(reach * 1.05),
      colors: GOLD,
      size: [4.4, 5.4],
      lifetime: [1.5, 1.9],
      gravity: 0.22,
      trail: { rate: 150, velocity: [0, 34], lifetime: [0.5, 1], size: [1.5, 2.6], twinkle: 0.3 },
      then: { count: 10, velocity: [40, 130], colors: [main], lifetime: [0.4, 0.7] },
    },
  ],

  senrin: ({ reach, palette }) => [
    {
      // Unlit carriers fly out and open one after another, each in a colour of its own.
      count: 16,
      velocity: ball(reach * 0.95, 0.5),
      colors: palette,
      lifetime: [0.45, 0.95],
      glow: 0,
      then: [
        { count: 26, velocity: shell(reach * 0.3), lifetime: [0.8, 1.1], glow: 1.2 },
        { count: 1, velocity: 0, look: 'star', colors: [WHITE], size: reach * 0.22, lifetime: [0.14, 0.18], fade: 1 },
      ],
    },
  ],

  dosei: ({ reach, main, accent }) => [
    { count: 64, pattern: 'ring', velocity: shell(reach), colors: [accent], size: [3.2, 3.8], lifetime: [1.6, 2], glow: 1.3 },
    { count: 70, velocity: ball(reach * 0.5, 0.5), colors: [main], size: [3, 3.8], lifetime: [1.4, 1.8], glow: 1.2 },
  ],

  heart: ({ reach, main, accent }) => [
    {
      count: 84,
      pattern: 'heart',
      velocity: shell(reach * 1.05),
      colors: [main],
      size: [3.4, 4.2],
      lifetime: [1.9, 2.3],
      gravity: 0.05,
      glow: 1.35,
      fade: 0.4,
    },
    { count: 36, velocity: ball(reach * 0.26, 0.3), colors: [accent], lifetime: [1.2, 1.6], gravity: 0.05, glow: 1.1 },
  ],

  tenmetsu: ({ reach }) => [
    {
      count: 90,
      velocity: ball(reach, 0.4),
      colors: SILVER,
      size: [2.4, 3.4],
      lifetime: [2.2, 3],
      gravity: 0.1,
      drag: 1.3,
      glow: 1.3,
      twinkle: 1,
      streak: 0,
      fade: 0.3,
    },
  ],
}

/** The burst point of a shell: from the top of the stage, in px, and its depth. */
const BURST_HEIGHT: Range = [0.14, 0.42]
const BURST_DEPTH: Range = [-280, 110]
/** A shell is fired from this far down the stage, just out of sight. */
const MORTAR = 1.03
/** Share of its climb a shell has left when it bursts: it is still rising, but only just. */
const SHORT_OF_APEX = 0.03

/**
 * 打ち上げ花火: fireworks. Shells climb from below the stage, trailing sparks,
 * and burst into light: chrysanthemums, peonies, willows and more.
 */
export const hanabi =
  ({ shells = 7, styles, colors = 'hanabi', origin, interval = 0.5, dim = 0.7 }: HanabiOptions = {}): Choreography =>
  (fx) => {
    const palette: readonly string[] = typeof colors === 'string' ? palettes[colors] : colors
    const kinds = styles === undefined ? (Object.keys(STYLES) as HanabiStyle[]) : [styles].flat()
    if (!palette?.length || !kinds.length) throw new TypeError('shuku: hanabi needs colours and styles')
    fx.dim(dim)

    repeat(fx, shells, interval, () => {
      const reach = Math.min(fx.width, fx.height) * within(fx, 0.2, 0.3)
      const burst = STYLES[anyOf(fx, kinds)]({ reach, palette, main: anyOf(fx, palette), accent: anyOf(fx, palette) })
      const then: SplitOptions[] = [
        ...burst,
        // The flash of the shell breaking open.
        { count: 1, velocity: 0, look: 'star', colors: [WHITE], size: reach * 0.9, lifetime: [0.16, 0.2], fade: 1 },
      ]

      if (origin !== undefined) {
        // Nothing to see of the shell itself: it is already where it bursts.
        fx.sparks({ origin, count: 1, velocity: 0, lifetime: [0, 0], glow: 0, then })
        return
      }

      // A shell climbs under gravity alone, so its launch speed decides how
      // high it gets. Work back from the point where it is to burst.
      const z = within(fx, ...BURST_DEPTH)
      const climb = (fx.height * (MORTAR - within(fx, ...BURST_HEIGHT))) / perspectiveScale(z)
      const apex = climb / (1 - SHORT_OF_APEX)
      const up = Math.sqrt(2 * GRAVITY * apex)
      const time = (up - Math.sqrt(2 * GRAVITY * (apex - climb))) / GRAVITY
      const x = within(fx, 0.14, 0.86)
      const drift = within(fx, -0.05, 0.05) * fx.width
      const across = drift / time

      fx.sparks({
        origin: { x: x - drift / fx.width, y: MORTAR, z },
        count: 1,
        angle: Math.atan2(up, across) / DEG,
        spread: 0,
        velocity: [Math.hypot(up, across), Math.hypot(up, across)],
        lifetime: [time, time],
        gravity: 1,
        drag: 0,
        colors: GOLD,
        size: [2.6, 3],
        glow: 0.85,
        streak: 0.05,
        fade: 0,
        trail: { rate: 70, velocity: [0, 18], lifetime: [0.25, 0.5], size: [1, 1.6], glow: 0.5 },
        then,
      })
    })
  }

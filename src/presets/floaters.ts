import { definedOnly } from '../core/options'
import type { Choreography, FloatersOptions } from '../types'

/** 風船: balloons let go below the stage, a few at a time, each trailing its string. */
export const balloons =
  (options: FloatersOptions = {}): Choreography =>
  (fx) =>
    fx.floaters({
      kind: 'balloon',
      origin: { x: [0.05, 0.95], y: 1.15, z: [-320, 160] },
      rate: 9,
      duration: 1.8,
      size: [52, 84],
      // Whatever the height of the stage, they take about as long to cross it.
      rise: [fx.height * 0.16, fx.height * 0.26],
      lifetime: 40,
      ...definedOnly(options),
    })

/** シャボン玉: soap bubbles drifting up, shimmering, and popping when their time comes. */
export const bubbles =
  (options: FloatersOptions = {}): Choreography =>
  (fx) =>
    fx.floaters({
      kind: 'bubble',
      origin: { x: [0.08, 0.92], y: 1.08, z: [-300, 200] },
      rate: 12,
      duration: 4,
      size: [22, 70],
      colors: 'pastel',
      rise: [fx.height * 0.07, fx.height * 0.16],
      turbulence: 1.4,
      sway: 1.6,
      lifetime: [2.5, 6.5],
      ...definedOnly(options),
    })

export interface LanternsOptions extends FloatersOptions {
  /** How far the page is darkened behind them, `0..1`. Default `0.6`. */
  dim?: number
}

/** 天灯: sky lanterns. Paper lanterns rise slowly into the dark, each with a flame inside. */
export const lanterns =
  ({ dim = 0.6, ...options }: LanternsOptions = {}): Choreography =>
  (fx) => {
    fx.dim(dim)
    fx.floaters({
      kind: 'lantern',
      origin: { x: [0.08, 0.92], y: [1.08, 1.3], z: [-520, 60] },
      rate: 3.5,
      duration: 5,
      size: [44, 68],
      colors: 'akari',
      rise: [fx.height * 0.07, fx.height * 0.12],
      turbulence: 0.6,
      sway: 0.7,
      // They go out one by one, well before the top of the stage.
      lifetime: [9, 14],
      ...definedOnly(options),
    })
  }

/**
 * Hearts rising from one spot, as when a crowd reacts. Any shape or emoji will
 * do in their place: `hearts({ shapes: ['👏', '🎉'] })`.
 */
export const hearts =
  (options: FloatersOptions = {}): Choreography =>
  (fx) =>
    fx.floaters({
      kind: 'shape',
      shapes: 'heart',
      origin: { x: 0.5, y: 0.85 },
      rate: 9,
      duration: 2.2,
      size: [22, 40],
      colors: ['#ff4d7d', '#ff7aa8', '#ff3b5c', '#ff9ac1'],
      rise: [150, 260],
      spread: 50,
      velocity: [80, 240],
      turbulence: 0.8,
      sway: 2.2,
      lifetime: [1.6, 2.6],
      ...definedOnly(options),
    })

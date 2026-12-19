import { definedOnly } from './core/options'
import { palettes } from './palettes'
import type { BurstOptions, Choreography, Composer, EmitOptions } from './types'

export interface CannonsOptions extends BurstOptions {
  /** Number of salvos. Default `3`. */
  rounds?: number
}

export interface FireworksOptions extends BurstOptions {
  /** Number of shells. Default `6`. */
  shells?: number
}

/**
 * Runs `step` `times` times, `gap` seconds apart. The first run is immediate,
 * so a mistake in the options surfaces where the preset is called.
 */
function repeat(fx: Composer, times: number, gap: number, step: () => void): void {
  if (times > 0) step()
  for (let turn = 1; turn < times; turn++) fx.after(turn * gap, step)
}

/** クラッカー: a party popper. A tight cone of paper, foil and streamers. */
export const popper =
  (options: BurstOptions = {}): Choreography =>
  (fx) =>
    fx.burst({
      origin: { x: 0.5, y: 0.8 },
      spread: 42,
      velocity: [700, fx.height * 3.2],
      count: 110,
      ribbons: 10,
      shapes: ['rect', 'rect', 'strip', 'circle', 'star'],
      materials: ['paper', 'paper', 'foil', 'holo'],
      depth: 0.6,
      ...definedOnly(options),
    })

/** Cannons in both bottom corners fire salvos across the stage. */
export const cannons =
  ({ rounds = 3, ...options }: CannonsOptions = {}): Choreography =>
  (fx) =>
    repeat(fx, rounds, 0.28, () => {
      for (const left of [true, false]) {
        fx.burst({
          origin: { x: left ? 0 : 1, y: 1 },
          angle: left ? 60 : 120,
          spread: 46,
          velocity: [fx.height * 1.1, fx.height * 3.6],
          count: 80,
          ribbons: 5,
          materials: ['paper', 'paper', 'foil', 'foil', 'holo'],
          ...definedOnly(options),
        })
      }
    })

/** Shells of foil and glitter burst in the upper half, each in its own colours. */
export const fireworks =
  ({ shells = 6, colors = 'festival', ...options }: FireworksOptions = {}): Choreography =>
  (fx) => {
    const palette = typeof colors === 'string' ? palettes[colors] : colors
    const anyColor = (): string => palette[Math.floor(fx.random() * palette.length)]

    repeat(fx, shells, 0.32, () => {
      const main = anyColor()
      fx.burst({
        origin: { x: 0.15 + fx.random() * 0.7, y: 0.14 + fx.random() * 0.36 },
        spread: 360,
        velocity: [180, 1900],
        count: 150,
        ribbons: 5,
        ribbonLength: [90, 170],
        ribbonWidth: [4, 6],
        size: [6, 13],
        colors: [main, main, anyColor(), '#ffffff'],
        shapes: ['square', 'circle', 'star', 'diamond'],
        materials: ['foil', 'foil', 'glitter', 'holo'],
        gravity: 0.6,
        turbulence: 0.6,
        depth: 1,
        lifetime: 5,
        ...definedOnly(options),
      })
    })
  }

/** Ticker tape drifting down across the whole width, in layers of depth. */
export const rain =
  (options: EmitOptions = {}): Choreography =>
  (fx) =>
    fx.emit({
      origin: { x: [-0.05, 1.05], y: -0.04, z: [-520, 380] },
      angle: 270,
      spread: 50,
      velocity: [10, 160],
      turbulence: 1.4,
      rate: fx.width * 0.05,
      duration: 4,
      ...definedOnly(options),
    })

/** A jet from the bottom centre that fans out overhead. */
export const fountain =
  (options: EmitOptions = {}): Choreography =>
  (fx) =>
    fx.emit({
      origin: { x: 0.5, y: 1 },
      spread: 24,
      velocity: [fx.height * 1.3, fx.height * 3.2],
      rate: 170,
      ribbonRate: 3,
      duration: 2.5,
      ...definedOnly(options),
    })

/** 花吹雪: cherry-blossom petals carried on a light breeze. */
export const sakura =
  (options: EmitOptions = {}): Choreography =>
  (fx) =>
    fx.emit({
      origin: { x: [-0.3, 1], y: -0.05, z: [-600, 400] },
      angle: 300,
      spread: 40,
      velocity: [40, 220],
      size: [13, 24],
      colors: 'sakura',
      shapes: 'petal',
      materials: 'paper',
      gravity: 0.7,
      wind: 90,
      turbulence: 1.8,
      spin: 0.55,
      lifetime: 14,
      rate: fx.width * 0.03,
      duration: 7,
      ...definedOnly(options),
    })

/** 金箔: a shower of gold-leaf flakes. */
export const kinpaku =
  (options: EmitOptions = {}): Choreography =>
  (fx) =>
    fx.emit({
      origin: { x: [-0.05, 1.05], y: -0.04, z: [-560, 400] },
      angle: 270,
      spread: 60,
      velocity: [20, 200],
      size: [5, 13],
      colors: 'kinpaku',
      shapes: ['square', 'rect', 'diamond', 'triangle'],
      materials: ['foil', 'foil', 'glitter'],
      gravity: 0.8,
      turbulence: 1.5,
      rate: fx.width * 0.075,
      duration: 4.5,
      ...definedOnly(options),
    })

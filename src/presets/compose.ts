import type { Composer } from '../types'

/**
 * Runs `step` `times` times, `gap` seconds apart. The first run is immediate,
 * so a mistake in the options surfaces where the preset is called.
 */
export function repeat(fx: Composer, times: number, gap: number, step: () => void): void {
  if (times > 0) step()
  for (let turn = 1; turn < times; turn++) fx.after(turn * gap, step)
}

/** A number between `min` and `max`, drawn from the stage's own random source. */
export const within = (fx: Composer, min: number, max: number): number => min + (max - min) * fx.random()

/** One of `items`, drawn from the stage's own random source. */
export const anyOf = <T>(fx: Composer, items: readonly T[]): T => items[Math.floor(fx.random() * items.length)]

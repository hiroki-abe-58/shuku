import type { Range } from './math'

/** Returns a float in `[0, 1)`. */
export type Rng = () => number

/** mulberry32: small, fast and seedable, so a stage can be made deterministic. */
export function createRng(seed: number = (Math.random() * 0x100000000) >>> 0): Rng {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * A number from `range`. A range that is one value gives that value, which
 * matters when it is `Infinity`: infinity less itself is not a number.
 */
export const between = (rng: Rng, range: Range): number => {
  const [from, to] = range
  // Drawn whatever the range, so that a seeded run takes the same course.
  const share = rng()
  return from === to ? from : from + (to - from) * share
}

export const pick = <T>(rng: Rng, items: ArrayLike<T>): T => items[(rng() * items.length) | 0]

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

export const between = (rng: Rng, range: Range): number =>
  range[0] + (range[1] - range[0]) * rng()

export const pick = <T>(rng: Rng, items: ArrayLike<T>): T => items[(rng() * items.length) | 0]

/** An inclusive `[min, max]` interval. */
export type Range = readonly [min: number, max: number]

export const DEG = Math.PI / 180

export const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

/** Hermite step that eases from 0 at `edge0` to 1 at `edge1`. */
export const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

export const toRange = (value: number | Range): Range =>
  typeof value === 'number' ? [value, value] : value

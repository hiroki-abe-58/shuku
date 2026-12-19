import { describe, expect, it } from 'vitest'
import { between, createRng, pick } from '../src/core/random'

const take = (seed: number, count: number): number[] => {
  const rng = createRng(seed)
  return Array.from({ length: count }, rng)
}

describe('createRng', () => {
  it('repeats the same sequence for the same seed', () => {
    expect(take(42, 20)).toEqual(take(42, 20))
  })

  it('gives a different sequence for a different seed', () => {
    expect(take(42, 20)).not.toEqual(take(43, 20))
  })

  it('stays in [0, 1) and is roughly uniform', () => {
    const values = take(7, 20000)
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...values)).toBeLessThan(1)
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length
    expect(mean).toBeCloseTo(0.5, 1)
  })
})

describe('between', () => {
  it('maps the unit interval onto the range', () => {
    expect(between(() => 0, [10, 20])).toBe(10)
    expect(between(() => 0.5, [10, 20])).toBe(15)
  })

  it('gives the one value of a range that is one value, infinity included', () => {
    expect(between(() => 0.5, [4, 4])).toBe(4)
    expect(between(() => 0.5, [Infinity, Infinity])).toBe(Infinity)
  })

  it('draws a number whatever the range, so that a seeded run takes the same course', () => {
    let drawn = 0
    between(() => drawn++, [4, 4])
    expect(drawn).toBe(1)
  })
})

describe('pick', () => {
  it('chooses by position and never runs past the end', () => {
    const items = ['a', 'b', 'c']
    expect(pick(() => 0, items)).toBe('a')
    expect(pick(() => 0.5, items)).toBe('b')
    expect(pick(() => 0.999999, items)).toBe('c')
  })
})

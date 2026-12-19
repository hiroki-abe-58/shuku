import { describe, expect, it } from 'vitest'
import type { Point, TornStyle } from '../src/shapes/torn'
import { tornCuts } from '../src/shapes/torn'

const STYLE: TornStyle = { variants: 12, sides: [3, 4, 5, 6], aspect: [0.3, 0.95], rough: 0.09, bare: 0.25 }

/** Twice the area the outline encloses; its sign says which way the outline runs. */
const doubleArea = (outline: readonly Point[]): number =>
  outline.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = outline[(i + 1) % outline.length]
    return sum + x * nextY - nextX * y
  }, 0)

const extent = (outline: readonly Point[], axis: 0 | 1): [number, number] => {
  const values = outline.map((point) => point[axis])
  return [Math.min(...values), Math.max(...values)]
}

describe('tornCuts', () => {
  const cuts = tornCuts(STYLE, 7)

  it('cuts as many pieces as asked for, the same ones for the same seed', () => {
    expect(cuts).toHaveLength(STYLE.variants)
    expect(tornCuts(STYLE, 7)).toEqual(cuts)
    expect(tornCuts(STYLE, 8)).not.toEqual(cuts)
  })

  it('fills the unit box exactly, long edge along x', () => {
    for (const { paper, aspect } of cuts) {
      for (const axis of [0, 1] as const) {
        const [min, max] = extent(paper, axis)
        expect(min).toBeCloseTo(-1)
        expect(max).toBeCloseTo(1)
      }
      expect(aspect).toBeGreaterThan(0)
      expect(aspect).toBeLessThanOrEqual(1)
    }
  })

  it('never cuts the same piece twice', () => {
    const outlines = new Set(cuts.map(({ paper }) => JSON.stringify(paper)))
    expect(outlines.size).toBe(cuts.length)
    expect(new Set(cuts.map(({ paper }) => paper.length)).size).toBeGreaterThan(1)
  })

  it('keeps the dye inside the sheet and leaves part of every piece bare', () => {
    for (const { paper, dye } of cuts) {
      expect(dye).toHaveLength(paper.length)
      const sheet = Math.abs(doubleArea(paper))
      const dyed = Math.abs(doubleArea(dye))
      expect(dyed).toBeLessThan(sheet)
      expect(dyed).toBeGreaterThan(sheet * 0.6)
      // Along part of the edge the dye runs right up to it.
      expect(dye.some((point, i) => point[0] === paper[i][0] && point[1] === paper[i][1])).toBe(true)
    }
  })

  it('tears every edge: no stretch of an outline is straight', () => {
    for (const { paper } of cuts) {
      let straight = 0
      for (let i = 0; i < paper.length; i++) {
        const [ax, ay] = paper[i]
        const [bx, by] = paper[(i + 1) % paper.length]
        const [cx, cy] = paper[(i + 2) % paper.length]
        const bend = (bx - ax) * (cy - by) - (by - ay) * (cx - bx)
        if (Math.abs(bend) < 1e-9) straight++
      }
      expect(straight).toBe(0)
    }
  })
})

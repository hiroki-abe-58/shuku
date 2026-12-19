import { describe, expect, it } from 'vitest'
import { DEG } from '../src/core/math'
import type { Area, StageRect } from '../src/core/options'
import { resolveOrigin, resolveSpawn, resolveStage } from '../src/core/options'
import { palettes } from '../src/palettes'
import type { PaletteName } from '../src/types'

const STAGE: StageRect = { left: 100, top: 50, width: 800, height: 600 }
const AREA: Area = { x: [400, 400], y: [360, 360], z: [0, 0] }

describe('resolveOrigin', () => {
  it('defaults to a little below the centre', () => {
    expect(resolveOrigin(undefined, STAGE)).toEqual({ x: [400, 400], y: [360, 360], z: [0, 0] })
  })

  it('scales fractions by the stage size and keeps depth in pixels', () => {
    expect(resolveOrigin({ x: [0, 1], y: 0.5, z: [-200, 100] }, STAGE)).toEqual({
      x: [0, 800],
      y: [300, 300],
      z: [-200, 100],
    })
  })

  it('converts a pointer position into stage pixels', () => {
    expect(resolveOrigin({ clientX: 300, clientY: 250 }, STAGE)).toEqual({
      x: [200, 200],
      y: [200, 200],
      z: [0, 0],
    })
  })

  it('rejects anything else', () => {
    expect(() => resolveOrigin({} as never, STAGE)).toThrow(TypeError)
  })
})

describe('resolveSpawn', () => {
  it('applies the defaults and converts degrees to radians', () => {
    const spec = resolveSpawn({}, AREA)
    expect(spec.x).toEqual(AREA.x)
    expect(spec.angle).toBeCloseTo(90 * DEG)
    expect(spec.spread).toBeCloseTo(70 * DEG)
    expect(spec.velocity).toEqual([500, 2100])
    expect(spec.colors).toHaveLength(palettes.festival.length)
    expect(spec.shapes.map(([shape]) => shape.name)).toEqual(['torn', 'torn', 'torn', 'sliver'])
    expect(spec.materials).toEqual([0, 0, 1])
  })

  it('gives a torn shape several variants and a geometric one a single cut', () => {
    const [torn, star] = resolveSpawn({ shapes: ['torn', 'star'] }, AREA).shapes
    expect(torn.length).toBeGreaterThan(1)
    expect(new Set(torn.map((shape) => shape.id)).size).toBe(torn.length)
    expect(star).toHaveLength(1)
  })

  it('reads a bare velocity as an upper bound', () => {
    expect(resolveSpawn({ velocity: 1000 }, AREA).velocity).toEqual([350, 1000])
  })

  it('accepts single values where lists are allowed', () => {
    const spec = resolveSpawn({ shapes: 'star', materials: 'glitter', size: 12 }, AREA)
    expect(spec.shapes.map(([shape]) => shape.name)).toEqual(['star'])
    expect(spec.materials).toEqual([3])
    expect(spec.size).toEqual([12, 12])
  })

  it('clamps what has hard limits', () => {
    const spec = resolveSpawn({ spread: 900, depth: 4, drag: -1, turbulence: -2, lifetime: 0 }, AREA)
    expect(spec.spread).toBeCloseTo(360 * DEG)
    expect(spec.depth).toBe(1)
    expect(spec.drag).toBe(0)
    expect(spec.turbulence).toBe(0)
    expect(spec.lifetime).toBe(0.1)
  })

  it('keeps the default when an option is explicitly undefined', () => {
    expect(resolveSpawn({ spread: undefined }, AREA).spread).toBeCloseTo(70 * DEG)
  })

  it('rejects an unknown palette, an empty list and an unknown material', () => {
    expect(() => resolveSpawn({ colors: 'nope' as PaletteName }, AREA)).toThrow(/palette/)
    expect(() => resolveSpawn({ colors: [] }, AREA)).toThrow(TypeError)
    expect(() => resolveSpawn({ shapes: [] }, AREA)).toThrow(/must not be empty/)
    expect(() => resolveSpawn({ materials: 'wood' as never }, AREA)).toThrow()
  })
})

describe('resolveStage', () => {
  it('applies the defaults', () => {
    expect(resolveStage({})).toEqual({
      zIndex: 2147483000,
      renderer: 'auto',
      maxPieces: 4000,
      maxRibbons: 160,
      pixelRatio: undefined,
      glints: 1,
      depthOfField: 1,
      motionBlur: 1,
      reducedMotion: 'respect',
      seed: undefined,
    })
  })

  it('reads false as off, true as the default and a number as a level', () => {
    const settings = resolveStage({ glints: true, depthOfField: 0.5, motionBlur: -3 })
    expect(resolveStage({ glints: false }).glints).toBe(0)
    expect(settings.glints).toBe(1)
    expect(settings.depthOfField).toBe(0.5)
    expect(settings.motionBlur).toBe(0)
  })

  it('keeps the pools at a whole number of at least one', () => {
    expect(resolveStage({ maxPieces: 12.7, maxRibbons: 0 })).toMatchObject({ maxPieces: 12, maxRibbons: 1 })
  })
})

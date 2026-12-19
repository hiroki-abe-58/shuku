import { describe, expect, it } from 'vitest'
import { resolveSparks } from '../src/core/options'
import { createRng } from '../src/core/random'
import * as S from '../src/core/sparks'
import { SPARK_DRAG, SparkStore, scatter, source, stepSparks } from '../src/core/sparks'
import type { SparkOptions } from '../src/types'

const DT = 1 / 60
const VIEW = { width: 1200, height: 800 }
const EFFECT = 3

/** Puts the source at rest in the middle of the stage, white. */
function rest(): void {
  Object.assign(source, { x: 600, y: 400, z: 0, vx: 0, vy: 0, vz: 0, red: 1, green: 1, blue: 1 })
}

/** Launches `count` sparks of `options` from the middle of the stage. */
function launch(options: SparkOptions, count: number, capacity = 2000) {
  const store = new SparkStore(capacity)
  const rng = createRng(7)
  rest()
  const born = scatter(store, resolveSparks(options), count, rng, EFFECT)
  return { store, rng, born }
}

/** Steps `store` for `seconds`, noting what is reported. */
function run(store: SparkStore, rng: () => number, seconds: number) {
  const log: string[] = []
  let born = 0
  let died = 0
  for (let frame = 0; frame < Math.round(seconds / DT); frame++) {
    stepSparks(
      store,
      DT,
      frame * DT,
      VIEW,
      rng,
      (effect, count) => {
        born += count
        log.push(`born ${effect} ${count}`)
      },
      (effect) => {
        died++
        log.push(`died ${effect}`)
      },
    )
  }
  return { born, died, log }
}

const velocity = (store: SparkStore, index: number) => {
  const o = index * S.SPARK_STRIDE
  return { x: store.data[o + S.VX], y: store.data[o + S.VY], z: store.data[o + S.VZ] }
}

describe('scatter', () => {
  it('fills a ball evenly at the speed asked for', () => {
    const { store, born } = launch({ velocity: [300, 300], depth: 1 }, 400)
    expect(born).toBe(400)

    const sum = { x: 0, y: 0, z: 0 }
    for (let i = 0; i < 400; i++) {
      const v = velocity(store, i)
      expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(300, 3)
      sum.x += v.x
      sum.y += v.y
      sum.z += v.z
    }
    // Evenly spread directions all but cancel out.
    expect(Math.hypot(sum.x, sum.y, sum.z) / 400).toBeLessThan(6)
  })

  it('keeps a cone within its spread around its angle', () => {
    // 90 degrees is straight up, which on screen is towards smaller y.
    const { store } = launch({ angle: 90, spread: 20, velocity: [200, 200], depth: 1 }, 100)
    for (let i = 0; i < 100; i++) {
      const v = velocity(store, i)
      const offAxis = Math.acos(-v.y / Math.hypot(v.x, v.y, v.z))
      expect(offAxis).toBeLessThanOrEqual((10 * Math.PI) / 180 + 1e-6)
    }
  })

  it('lays a ring in one plane', () => {
    const { store } = launch({ pattern: 'ring', velocity: [200, 200], depth: 1 }, 60)
    const a = velocity(store, 0)
    const b = velocity(store, 15)
    const normal = { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }
    const length = Math.hypot(normal.x, normal.y, normal.z)
    for (let i = 0; i < 60; i++) {
      const v = velocity(store, i)
      expect(Math.abs(v.x * normal.x + v.y * normal.y + v.z * normal.z) / length).toBeLessThan(1e-2)
      expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(200, 2)
    }
  })

  it('keeps a heart the right way up', () => {
    const { store } = launch({ pattern: 'heart', velocity: [200, 200], depth: 1 }, 120)
    let tip = velocity(store, 0)
    let rises = 0
    for (let i = 0; i < 120; i++) {
      const v = velocity(store, i)
      if (v.y > tip.y) tip = v
      if (v.y < 0) rises++
    }
    // The point of a heart is its lowest part, and it sits on the centre line.
    expect(tip.y).toBeGreaterThan(160)
    expect(Math.abs(tip.x)).toBeLessThan(20)
    // Its two lobes take up more of the outline than its point.
    expect(rises).toBeGreaterThan(60)
  })

  it('stops at the capacity of the pool', () => {
    const { store, born } = launch({}, 50, 20)
    expect(born).toBe(20)
    expect(store.count).toBe(20)
  })
})

describe('SparkStore', () => {
  it('makes its pool only when it is first asked for', () => {
    // Far more than could ever be allocated, which is fine as long as nothing asks for it.
    const store = new SparkStore(2 ** 40)
    expect(() => run(store, createRng(1), 0.1)).not.toThrow()
    expect(() => store.data).toThrow(RangeError)
  })
})

describe('stepSparks', () => {
  it('brings a spark to rest about speed / drag away', () => {
    const { store, rng } = launch({ angle: 0, spread: 0, velocity: [340, 340], gravity: 0, lifetime: [60, 60] }, 1)
    run(store, rng, 12)
    expect(store.data[S.PX] - 600).toBeCloseTo(340 / SPARK_DRAG, 0)
    expect(store.data[S.PY]).toBeCloseTo(400, 3)
  })

  it('burns a spark out at the end of its life and reports it', () => {
    const { store, rng } = launch({ velocity: 0, gravity: 0, lifetime: [0.5, 0.5] }, 10)
    expect(run(store, rng, 0.4)).toMatchObject({ died: 0 })
    expect(store.count).toBe(10)
    expect(run(store, rng, 0.2)).toMatchObject({ died: 10, born: 0 })
    expect(store.count).toBe(0)
  })

  it('removes a spark that falls off the bottom of the stage', () => {
    const { store, rng } = launch({ angle: 270, spread: 0, velocity: [900, 900], drag: 0, lifetime: [60, 60] }, 1)
    const { log } = run(store, rng, 2)
    expect(log).toEqual([`died ${EFFECT}`])
  })

  it('fades in and out over the shares of its life it is given', () => {
    const { store, rng } = launch({ velocity: 0, gravity: 0, lifetime: [1, 1], glow: 2, fade: [0.5, 0.3] }, 1)
    run(store, rng, 0.25)
    expect(store.data[S.GLOW]).toBeCloseTo(1, 3)
    run(store, rng, 0.35)
    expect(store.data[S.GLOW]).toBeCloseTo(2, 5)
    run(store, rng, 0.25)
    expect(store.data[S.GLOW]).toBeCloseTo(1, 3)
  })

  it('grows as it ages', () => {
    const { store, rng } = launch({ velocity: 0, gravity: 0, lifetime: [1, 1], size: 10, grow: 3 }, 1)
    run(store, rng, 0.5)
    expect(store.data[S.SPAN]).toBeCloseTo(20, 0)
    expect(store.data[S.SIZE]).toBe(10)
  })

  it('sheds embers along its path at the rate asked for', () => {
    const { store, rng } = launch(
      {
        angle: 0,
        spread: 0,
        velocity: [600, 600],
        gravity: 0,
        drag: 0,
        lifetime: [60, 60],
        trail: { rate: 100, velocity: 0, gravity: 0, lifetime: [60, 60] },
      },
      1,
    )
    const { born, died } = run(store, rng, 0.5)
    expect(died).toBe(0)
    expect(born).toBe(50)
    expect(store.count).toBe(51)

    // Each ember stays where it was dropped: somewhere the spark has been.
    const head = store.data[S.PX]
    for (let i = 1; i < store.count; i++) {
      const x = store.data[i * S.SPARK_STRIDE + S.PX]
      expect(x).toBeGreaterThanOrEqual(600)
      expect(x).toBeLessThanOrEqual(head)
      expect(store.data[i * S.SPARK_STRIDE + S.PY]).toBeCloseTo(400, 3)
    }
  })

  it('splits into children that start where it ended, moving and coloured as it was', () => {
    const { store, rng } = launch(
      {
        angle: 0,
        spread: 0,
        velocity: [200, 200],
        colors: ['#ff0000'],
        gravity: 0,
        drag: 0,
        lifetime: [0.1, 0.1],
        then: [
          { count: 3, velocity: 0, inherit: 1, gravity: 0, drag: 0, lifetime: [60, 60] },
          { count: 2, velocity: 0, inherit: 0, colors: ['#0000ff'], gravity: 0, lifetime: [60, 60] },
        ],
      },
      1,
    )
    const { log } = run(store, rng, 0.2)
    // The children are counted before the parent is counted out, so that the
    // effect they belong to is never seen empty in between.
    expect(log).toEqual([`born ${EFFECT} 5`, `died ${EFFECT}`])
    expect(store.count).toBe(5)

    const moving = [0, 1, 2, 3, 4].filter((i) => velocity(store, i).x > 100)
    expect(moving).toHaveLength(3)
    for (let i = 0; i < 5; i++) {
      const o = i * S.SPARK_STRIDE
      const inherited = moving.includes(i)
      expect(store.data[o + S.RED]).toBeCloseTo(inherited ? 1 : 0, 5)
      expect(store.data[o + S.BLUE]).toBeCloseTo(inherited ? 0 : 1, 5)
      expect(store.data[o + S.EFFECT]).toBe(EFFECT)
      expect(store.data[o + S.PX]).toBeGreaterThan(615)
    }
  })

  it('gives up its own place to what it splits into when the pool is full', () => {
    const { store, rng } = launch({ lifetime: [0.1, 0.1], then: { count: 1, lifetime: [60, 60] } }, 1, 1)
    const { log } = run(store, rng, 0.2)
    expect(log).toEqual([`born ${EFFECT} 1`, `died ${EFFECT}`])
    expect(store.count).toBe(1)
  })

  it('burns for ever when its lifetime is infinite, at full brightness', () => {
    const { store, rng } = launch({ velocity: 0, gravity: 0, lifetime: Infinity, glow: 1.5 }, 1)
    expect(store.data[S.LIFE]).toBe(Infinity)
    expect(run(store, rng, 5).died).toBe(0)
    expect(store.data[S.GLOW]).toBeCloseTo(1.5, 5)
    expect(store.data[S.SPAN]).toBe(store.data[S.SIZE])
  })

  it('aims the children of a moving spark along its flight', () => {
    const { store, rng } = launch(
      {
        angle: 90,
        spread: 0,
        velocity: [300, 300],
        gravity: 0,
        drag: 0,
        lifetime: [0.1, 0.1],
        then: { count: 8, spread: 30, velocity: [100, 100], inherit: 0, gravity: 0, drag: 0, lifetime: [60, 60] },
      },
      1,
    )
    run(store, rng, 0.2)
    expect(store.count).toBe(8)
    for (let i = 0; i < 8; i++) expect(velocity(store, i).y).toBeLessThan(-90)
  })

  it('carries on through nested splits until the last generation is gone', () => {
    const { store, rng } = launch(
      {
        velocity: 0,
        gravity: 0,
        lifetime: [0.1, 0.1],
        then: { count: 4, gravity: 0, lifetime: [0.1, 0.1], then: { count: 3, gravity: 0, lifetime: [0.1, 0.1] } },
      },
      1,
    )
    const { born, died } = run(store, rng, 0.5)
    expect(born).toBe(4 + 12)
    expect(died).toBe(1 + 4 + 12)
    expect(store.count).toBe(0)
  })
})

import { describe, expect, it } from 'vitest'
import * as F from '../src/core/floaters'
import { FLOATER_LOOKS, FloaterStore, spawnFloater, stepFloaters } from '../src/core/floaters'
import { resolveFloaters } from '../src/core/options'
import { createRng } from '../src/core/random'
import type { FloatersOptions } from '../src/types'

const DT = 1 / 60
const VIEW = { width: 1200, height: 800 }
const AREA = { x: [600, 600], y: [700, 700], z: [0, 0] } as const
/** Still air, so that only the floater's own rise moves it. */
const CALM: FloatersOptions = { turbulence: 0, sway: 0, wind: 0, velocity: 0 }

function release(options: FloatersOptions, count = 1, capacity = 50) {
  const store = new FloaterStore(capacity)
  const rng = createRng(11)
  const spec = resolveFloaters({ ...CALM, ...options }, AREA)
  let fitted = 0
  for (let i = 0; i < count; i++) if (spawnFloater(store, spec, rng, VIEW, 5)) fitted++
  return { store, fitted }
}

function run(store: FloaterStore, seconds: number): number[] {
  const deaths: number[] = []
  for (let frame = 0; frame < Math.round(seconds / DT); frame++) {
    stepFloaters(store, DT, frame * DT, VIEW, (effect) => deaths.push(effect))
  }
  return deaths
}

describe('floaters', () => {
  it('rise through still air at their own speed', () => {
    const { store } = release({ rise: [100, 100], lifetime: [60, 60] })
    run(store, 3)
    // It takes up its speed over a moment, so it is a little short of both.
    expect(store.data[F.VY]).toBeGreaterThan(-100)
    expect(store.data[F.VY]).toBeLessThan(-98)
    expect(700 - store.data[F.PY]).toBeGreaterThan(220)
    expect(700 - store.data[F.PY]).toBeLessThan(300)
    expect(store.data[F.PX]).toBeCloseTo(600, 3)
  })

  it('are carried by the wind and lean into it', () => {
    const { store } = release({ kind: 'balloon', rise: [0, 0], wind: 120, lifetime: [60, 60] })
    run(store, 2)
    expect(store.data[F.VX]).toBeGreaterThan(100)
    expect(store.data[F.TILT]).toBeGreaterThan(0.2)

    // A bubble is round: it has nothing to lean with.
    const bubble = release({ kind: 'bubble', rise: [0, 0], wind: 120, lifetime: [60, 60] }).store
    run(bubble, 2)
    expect(bubble.data[F.TILT]).toBe(0)
  })

  it('leave once they are off the top of the stage, string and all', () => {
    const { store } = release({ kind: 'balloon', size: 60, rise: [100, 100], lifetime: [60, 60] })
    run(store, 1)
    // Past the top edge, but its string still hangs into view.
    store.data[F.PY] = -100
    expect(run(store, DT)).toEqual([])
    store.data[F.PY] = -200
    expect(run(store, DT)).toEqual([5])
    expect(store.count).toBe(0)
  })

  it('stay until they leave the stage when their lifetime is infinite', () => {
    const { store } = release({ kind: 'balloon', rise: [0, 0], lifetime: Infinity })
    expect(store.data[F.LIFE]).toBe(Infinity)
    expect(run(store, 5)).toEqual([])
    expect(store.data[F.EXIT]).toBe(0)
    expect(store.data[F.ALPHA]).toBe(1)
  })

  it('go at the end of their life, after an exit', () => {
    const { store } = release({ kind: 'bubble', rise: [0, 0], lifetime: [1, 1] })
    run(store, 0.5)
    expect(store.data[F.EXIT]).toBe(0)
    expect(store.data[F.ALPHA]).toBe(1)
    run(store, 0.45)
    expect(store.data[F.EXIT]).toBeGreaterThan(0.5)
    expect(run(store, 0.1)).toEqual([5])
  })

  it('take the look, colour and size asked for', () => {
    const { store } = release({ kind: 'lantern', size: 80, colors: ['#ff0000'] })
    expect(FLOATER_LOOKS[store.data[F.LOOK]]).toBe('lantern')
    expect(store.data[F.RADIUS]).toBe(40)
    expect([store.data[F.RED], store.data[F.GREEN], store.data[F.BLUE]]).toEqual([1, 0, 0])
    expect(store.data[F.ASPECT]).toBe(1)
  })

  it('stop at the capacity of the pool', () => {
    const { store, fitted } = release({}, 8, 5)
    expect(fitted).toBe(5)
    expect(store.count).toBe(5)
  })

  it('are drawn far to near', () => {
    const store = new FloaterStore(4)
    const rng = createRng(2)
    for (const z of [50, -300, 120]) {
      spawnFloater(store, resolveFloaters(CALM, { ...AREA, z: [z, z] }), rng, VIEW, 0)
    }
    expect([...store.depthOrder()]).toEqual([1, 0, 2])
  })
})

describe('resolveFloaters', () => {
  it('rejects a kind it does not know', () => {
    expect(() => resolveFloaters({ kind: 'kite' as never }, AREA)).toThrow(/unknown floater kind/)
  })

  it('resolves shapes only for a stream that draws them', () => {
    expect(resolveFloaters({ kind: 'balloon', shapes: ['heart', 'star'] }, AREA).shapes).toEqual([])
    expect(resolveFloaters({ kind: ['balloon', 'shape'], shapes: ['heart', 'star'] }, AREA).shapes).toHaveLength(2)
    expect(() => resolveFloaters({ kind: 'shape', shapes: [] }, AREA)).toThrow(/must not be empty/)
  })

  it('spreads a bare lifetime a little either side of itself', () => {
    expect(resolveFloaters({ lifetime: 10 }, AREA).lifetime).toEqual([8.5, 11.5])
    expect(resolveFloaters({ lifetime: [2, 3] }, AREA).lifetime).toEqual([2, 3])
  })
})

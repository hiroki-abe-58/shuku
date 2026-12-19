import { describe, expect, it } from 'vitest'
import { CAMERA_DISTANCE, perspectiveScale } from '../src/core/camera'
import { DEG } from '../src/core/math'
import type { Area } from '../src/core/options'
import { resolveSpawn } from '../src/core/options'
import * as P from '../src/core/pieces'
import { PieceStore, stepPieces } from '../src/core/pieces'
import { createRng } from '../src/core/random'
import * as R from '../src/core/ribbons'
import { FRAME_FLOATS, RibbonStore, ribbonFrames, stepRibbons } from '../src/core/ribbons'
import { spawnPiece, spawnRibbon } from '../src/core/spawn'
import type { SpawnOptions } from '../src/types'

const VIEW = { width: 1200, height: 800 }
const CENTRE: Area = { x: [600, 600], y: [480, 480], z: [0, 0] }
const DT = 1 / 60

const spec = (options: SpawnOptions = {}) => resolveSpawn(options, CENTRE)

const field = (store: PieceStore, index: number, offset: number): number =>
  store.data[index * P.PIECE_STRIDE + offset]

function launchPieces(count: number, options: SpawnOptions = {}, seed = 1): PieceStore {
  const store = new PieceStore(count)
  const rng = createRng(seed)
  for (let i = 0; i < count; i++) spawnPiece(store, spec(options), rng, VIEW, 0)
  return store
}

describe('spawnPiece', () => {
  it('launches straight along the angle when the cone is closed', () => {
    const store = launchPieces(50, { angle: 90, spread: 0, depth: 0, velocity: [400, 900] })
    for (let i = 0; i < store.count; i++) {
      expect(field(store, i, P.VX)).toBeCloseTo(0, 3)
      expect(field(store, i, P.VZ)).toBeCloseTo(0, 3)
      expect(-field(store, i, P.VY)).toBeGreaterThanOrEqual(400)
      expect(-field(store, i, P.VY)).toBeLessThanOrEqual(900)
    }
  })

  it('keeps every heading inside the cone', () => {
    const store = launchPieces(300, { angle: 0, spread: 40, depth: 0 })
    for (let i = 0; i < store.count; i++) {
      const heading = Math.atan2(-field(store, i, P.VY), field(store, i, P.VX))
      expect(Math.abs(heading)).toBeLessThanOrEqual(20 * DEG + 1e-6)
    }
  })

  it('starts inside the launch volume, as seen on screen, with a unit orientation', () => {
    const store = new PieceStore(100)
    const rng = createRng(3)
    const boxed = resolveSpawn({}, { x: [100, 300], y: [-40, -20], z: [-500, 200] })
    for (let i = 0; i < 100; i++) spawnPiece(store, boxed, rng, VIEW, 0)

    for (let i = 0; i < store.count; i++) {
      const z = field(store, i, P.PZ)
      expect(z).toBeGreaterThanOrEqual(-500)
      expect(z).toBeLessThanOrEqual(200)
      // Whatever its depth, a piece appears where the origin says: here, above the top edge.
      const scale = perspectiveScale(z)
      const screenX = VIEW.width / 2 + (field(store, i, P.PX) - VIEW.width / 2) * scale
      const screenY = VIEW.height / 2 + (field(store, i, P.PY) - VIEW.height / 2) * scale
      expect(screenX).toBeGreaterThanOrEqual(100 - 0.01)
      expect(screenX).toBeLessThanOrEqual(300 + 0.01)
      expect(screenY).toBeGreaterThanOrEqual(-40 - 0.01)
      expect(screenY).toBeLessThanOrEqual(-20 + 0.01)
      const norm = Math.hypot(
        field(store, i, P.QX),
        field(store, i, P.QY),
        field(store, i, P.QZ),
        field(store, i, P.QW),
      )
      expect(norm).toBeCloseTo(1, 5)
    }
  })

  it('reports a full pool instead of overwriting it', () => {
    const store = new PieceStore(2)
    const rng = createRng(1)
    expect(spawnPiece(store, spec(), rng, VIEW, 0)).toBe(true)
    expect(spawnPiece(store, spec(), rng, VIEW, 0)).toBe(true)
    expect(spawnPiece(store, spec(), rng, VIEW, 0)).toBe(false)
    expect(store.count).toBe(2)
  })
})

describe('stepPieces', () => {
  it('keeps every value finite and every orientation normalised', () => {
    const store = launchPieces(200)
    const rng = createRng(9)
    for (let frame = 0; frame < 120; frame++) {
      stepPieces(store, DT, frame * DT, VIEW, rng, () => {})
    }

    expect(store.count).toBeGreaterThan(0)
    for (let i = 0; i < store.count; i++) {
      const piece = store.data.subarray(i * P.PIECE_STRIDE, (i + 1) * P.PIECE_STRIDE)
      expect(piece.every(Number.isFinite)).toBe(true)
      expect(Math.hypot(piece[P.QX], piece[P.QY], piece[P.QZ], piece[P.QW])).toBeCloseTo(1, 4)
    }
  })

  it('removes every piece in the end and reports each one once', () => {
    const store = launchPieces(200)
    const rng = createRng(9)
    let deaths = 0
    for (let frame = 0; frame < 60 * 12 && store.count > 0; frame++) {
      stepPieces(store, DT, frame * DT, VIEW, rng, () => deaths++)
    }
    expect(store.count).toBe(0)
    expect(deaths).toBe(200)
  })

  it('reports the effect each removed piece belonged to', () => {
    const store = new PieceStore(3)
    const rng = createRng(4)
    const brief = spec({ lifetime: 0.1 })
    for (const effect of [5, 6, 7]) spawnPiece(store, brief, rng, VIEW, effect)

    const reported: number[] = []
    for (let frame = 0; frame < 30; frame++) {
      stepPieces(store, DT, frame * DT, VIEW, rng, (effect) => reported.push(effect))
    }
    expect(reported.sort()).toEqual([5, 6, 7])
  })

  it('lets paper sink far more slowly than free fall', () => {
    const store = launchPieces(100, { velocity: 0, turbulence: 0, lifetime: 30 })
    const rng = createRng(2)
    for (let frame = 0; frame < 90; frame++) stepPieces(store, DT, frame * DT, VIEW, rng, () => {})

    // After 1.5 s free fall would be at 900 * 1.5 = 1350 px/s.
    for (let i = 0; i < store.count; i++) expect(field(store, i, P.VY)).toBeLessThan(700)
  })
})

describe('PieceStore.depthOrder', () => {
  it('lists the pieces from far to near', () => {
    const store = new PieceStore(64)
    const rng = createRng(11)
    for (let i = 0; i < 64; i++) store.data[store.alloc() + P.PZ] = rng() * 1500 - 1200

    const order = store.depthOrder().subarray(0, store.count)
    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 64 }, (_, i) => i))
    // Depth is bucketed, so neighbours may tie within one bucket's width.
    const bucket = (0.72 + 2) * 900 / 1023
    for (let i = 1; i < order.length; i++) {
      expect(field(store, order[i], P.PZ)).toBeGreaterThanOrEqual(field(store, order[i - 1], P.PZ) - bucket)
    }
  })
})

describe('ribbons', () => {
  function launchRibbons(count: number, options: SpawnOptions = {}): RibbonStore {
    const store = new RibbonStore(count)
    const rng = createRng(5)
    for (let i = 0; i < count; i++) spawnRibbon(store, spec(options), rng, VIEW, 0)
    return store
  }

  const headSpeed = (store: RibbonStore, index: number): number => {
    const n = index * R.RIBBON_NODES * 3
    return Math.hypot(store.velocities[n], store.velocities[n + 1], store.velocities[n + 2])
  }

  it('gain no speed from weaving, however strong the turbulence', () => {
    const store = launchRibbons(40, { turbulence: 8, lifetime: 30 })
    let fastest = 0
    for (let i = 0; i < store.count; i++) fastest = Math.max(fastest, headSpeed(store, i))

    // Coarse steps are the hard case: the turn per step is larger.
    for (let frame = 0; frame < 90; frame++) {
      stepRibbons(store, 1 / 30, frame / 30, VIEW, () => {})
      for (let i = 0; i < store.count; i++) {
        expect(headSpeed(store, i)).toBeLessThan(fastest * 4)
      }
    }
  })

  it('fade as they near the camera and are removed before they reach it', () => {
    // Weightless and at rest, so the head stays where the test puts it.
    const store = launchRibbons(1, { velocity: 0, gravity: 0, turbulence: 0, lifetime: 30 })
    let deaths = 0
    const step = (): void => stepRibbons(store, DT, 0, VIEW, () => deaths++)
    const HEAD_Z = 2

    store.nodes[HEAD_Z] = CAMERA_DISTANCE * 0.6
    step()
    expect(store.count).toBe(1)
    expect(store.data[R.R_ALPHA]).toBeGreaterThan(0)
    expect(store.data[R.R_ALPHA]).toBeLessThan(1)

    store.nodes[HEAD_Z] = CAMERA_DISTANCE * 0.8
    step()
    expect(store.count).toBe(0)
    expect(deaths).toBe(1)
  })

  it('never stretch: each node stays within one segment of the node ahead', () => {
    const store = launchRibbons(12)
    for (let frame = 0; frame < 120; frame++) stepRibbons(store, DT, frame * DT, VIEW, () => {})

    expect(store.count).toBeGreaterThan(0)
    for (let i = 0; i < store.count; i++) {
      const segment = store.data[i * R.RIBBON_STRIDE + R.R_SEGMENT]
      const nodes = store.nodes.subarray(i * R.RIBBON_NODES * 3, (i + 1) * R.RIBBON_NODES * 3)
      expect(nodes.every(Number.isFinite)).toBe(true)
      for (let j = 1; j < R.RIBBON_NODES; j++) {
        const gap = Math.hypot(
          nodes[j * 3] - nodes[j * 3 - 3],
          nodes[j * 3 + 1] - nodes[j * 3 - 2],
          nodes[j * 3 + 2] - nodes[j * 3 - 1],
        )
        expect(gap).toBeLessThanOrEqual(segment * 1.001)
      }
    }
  })

  it('unroll from the launch point', () => {
    const store = launchRibbons(1)
    const span = (): number =>
      Math.hypot(
        store.nodes[0] - store.nodes[(R.RIBBON_NODES - 1) * 3],
        store.nodes[1] - store.nodes[(R.RIBBON_NODES - 1) * 3 + 1],
      )

    expect(span()).toBe(0)
    for (let frame = 0; frame < 30; frame++) stepRibbons(store, DT, frame * DT, VIEW, () => {})
    expect(span()).toBeGreaterThan(50)
  })

  it('are all removed in the end', () => {
    const store = launchRibbons(12)
    let deaths = 0
    for (let frame = 0; frame < 60 * 14 && store.count > 0; frame++) {
      stepRibbons(store, DT, frame * DT, VIEW, () => deaths++)
    }
    expect(store.count).toBe(0)
    expect(deaths).toBe(12)
  })

  it('give every node a unit tangent and a unit width direction across it', () => {
    const store = launchRibbons(1)
    for (let frame = 0; frame < 60; frame++) stepRibbons(store, DT, frame * DT, VIEW, () => {})

    const frames = new Float32Array(R.RIBBON_NODES * FRAME_FLOATS)
    ribbonFrames(store, 0, frames)
    for (let j = 0; j < R.RIBBON_NODES; j++) {
      const [, , , tx, ty, tz, sx, sy, sz] = frames.subarray(j * FRAME_FLOATS, (j + 1) * FRAME_FLOATS)
      expect(Math.hypot(tx, ty, tz)).toBeCloseTo(1, 4)
      expect(Math.hypot(sx, sy, sz)).toBeCloseTo(1, 4)
      expect(tx * sx + ty * sy + tz * sz).toBeCloseTo(0, 4)
    }
  })
})

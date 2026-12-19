import { describe, expect, it } from 'vitest'
import { resolveFloaters, resolveSparks, resolveSpawn } from '../src/core/options'
import { createRng } from '../src/core/random'
import type { Effect } from '../src/core/scene'
import { Scene } from '../src/core/scene'
import { SPARK_STRIDE } from '../src/core/sparks'
import type { SparkOptions, SpawnOptions } from '../src/types'

const DT = 1 / 60
const HERE = { x: [600, 600], y: [400, 400], z: [0, 0] } as const

function createScene(maxPieces = 500, maxRibbons = 20): Scene {
  const scene = new Scene({ maxPieces, maxRibbons, maxSparks: 400, maxFloaters: 20, rng: createRng(1) })
  scene.width = 1200
  scene.height = 800
  return scene
}

const spec = (options: SpawnOptions = {}) =>
  resolveSpawn(options, { x: [600, 600], y: [480, 480], z: [0, 0] })

/** Opens an effect, lets `setup` fill it, and seals it, as `Stage.play` does. */
function play(scene: Scene, setup: (effect: Effect) => void): Effect {
  const effect = scene.begin()
  setup(effect)
  scene.seal(effect)
  return effect
}

function run(scene: Scene, seconds: number): void {
  for (let frame = 0; frame < Math.round(seconds / DT); frame++) scene.step(DT)
}

/** Resolves to whether `effect.done` has already settled. */
async function finished(effect: Effect): Promise<boolean> {
  let settled = false
  void effect.done.then(() => (settled = true))
  await Promise.resolve()
  return settled
}

describe('Scene', () => {
  it('finishes a burst once its last piece is gone', async () => {
    const scene = createScene()
    const effect = play(scene, (fx) => scene.burst(fx, spec(), 100, 4))

    expect(scene.pieces.count).toBe(100)
    expect(scene.ribbons.count).toBe(4)
    expect(effect.alive).toBe(104)
    expect(await finished(effect)).toBe(false)

    run(scene, 14)
    expect(scene.idle).toBe(true)
    expect(await finished(effect)).toBe(true)
  })

  it('finishes an effect that launched nothing as soon as it is sealed', async () => {
    const scene = createScene()
    expect(await finished(play(scene, () => {}))).toBe(true)
  })

  it('emits at the requested rate for the requested time', () => {
    const scene = createScene()
    // Weightless and at rest, so nothing leaves the stage while it is being counted.
    const hovering = spec({ velocity: 0, gravity: 0, turbulence: 0, lifetime: 60 })
    const effect = play(scene, (fx) => scene.emit(fx, hovering, 50, 2, 1))

    run(scene, 0.5)
    expect(scene.pieces.count).toBeGreaterThanOrEqual(24)
    expect(scene.pieces.count).toBeLessThanOrEqual(25)

    run(scene, 1)
    // 50 pieces and 2 streamers over one second, give or take a rounding error, and none after it.
    expect(scene.pieces.count).toBeGreaterThanOrEqual(49)
    expect(scene.pieces.count).toBeLessThanOrEqual(50)
    expect(scene.ribbons.count).toBeGreaterThanOrEqual(1)
    expect(scene.ribbons.count).toBeLessThanOrEqual(2)
    expect(effect.pending).toBe(0)
  })

  it('runs timers on scene time, in order', () => {
    const scene = createScene()
    const calls: string[] = []
    play(scene, (fx) => {
      scene.after(fx, 0.5, () => calls.push('late'))
      scene.after(fx, 0.2, () => calls.push('early'))
    })

    run(scene, 0.1)
    expect(calls).toEqual([])
    run(scene, 0.2)
    expect(calls).toEqual(['early'])
    run(scene, 0.3)
    expect(calls).toEqual(['early', 'late'])
  })

  it('keeps an effect open while a timer may still launch something', async () => {
    const scene = createScene()
    const effect = play(scene, (fx) => scene.after(fx, 0.3, () => scene.burst(fx, spec(), 10, 0)))

    expect(await finished(effect)).toBe(false)
    run(scene, 0.4)
    expect(scene.pieces.count).toBe(10)
    expect(await finished(effect)).toBe(false)
    run(scene, 12)
    expect(await finished(effect)).toBe(true)
  })

  it('stops launching on stop() but lets the pieces in the air finish', async () => {
    const scene = createScene()
    let lateBursts = 0
    const effect = play(scene, (fx) => {
      scene.burst(fx, spec(), 20, 0)
      scene.emit(fx, spec(), 100, 0, 5)
      scene.after(fx, 1, () => lateBursts++)
    })

    run(scene, 0.2)
    const inTheAir = scene.pieces.count
    effect.stop()
    run(scene, 1.5)

    expect(lateBursts).toBe(0)
    expect(scene.pieces.count).toBeLessThanOrEqual(inTheAir)
    expect(await finished(effect)).toBe(false)
    run(scene, 12)
    expect(await finished(effect)).toBe(true)
  })

  it('ignores launches into an effect that was stopped', () => {
    const scene = createScene()
    const effect = play(scene, () => {})
    effect.stop()
    scene.burst(effect, spec(), 10, 1)
    scene.emit(effect, spec(), 10, 0, 1)
    scene.after(effect, 0, () => {})
    expect(scene.idle).toBe(true)
  })

  it('finishes one effect without waiting for another', async () => {
    const scene = createScene()
    const brief = play(scene, (fx) => scene.burst(fx, spec({ lifetime: 0.2 }), 10, 0))
    const long = play(scene, (fx) => scene.burst(fx, spec({ lifetime: 30, velocity: 0 }), 10, 0))

    run(scene, 0.5)
    expect(await finished(brief)).toBe(true)
    expect(await finished(long)).toBe(false)
  })

  it('clears everything and finishes every effect at once', async () => {
    const scene = createScene()
    const burst = play(scene, (fx) => scene.burst(fx, spec(), 50, 2))
    const stream = play(scene, (fx) => scene.emit(fx, spec(), 50, 0, Infinity))
    run(scene, 0.2)

    scene.clear()
    expect(scene.idle).toBe(true)
    expect(await finished(burst)).toBe(true)
    expect(await finished(stream)).toBe(true)
  })

  it('drops what does not fit in the pools', async () => {
    const scene = createScene(30, 2)
    const effect = play(scene, (fx) => scene.burst(fx, spec(), 100, 10))

    expect(scene.pieces.count).toBe(30)
    expect(scene.ribbons.count).toBe(2)
    expect(effect.alive).toBe(32)
    run(scene, 14)
    expect(await finished(effect)).toBe(true)
  })

  it('contains a timer that throws', async () => {
    const scene = createScene()
    const calls: string[] = []
    const faulty = play(scene, (fx) =>
      scene.after(fx, 0.1, () => {
        throw new Error('boom')
      }),
    )
    const healthy = play(scene, (fx) => scene.after(fx, 0.1, () => calls.push('ran')))

    expect(() => run(scene, 0.2)).toThrow('boom')
    // The failed effect is over, and the timer that was due in the same step is not lost.
    expect(await finished(faulty)).toBe(true)
    expect(calls).toEqual([])
    run(scene, 0.1)
    expect(calls).toEqual(['ran'])
    expect(await finished(healthy)).toBe(true)
  })

  it('lets a timer stop its own effect', async () => {
    const scene = createScene()
    let later = 0
    const effect = play(scene, (fx) => {
      scene.after(fx, 0.1, () => fx.stop())
      scene.after(fx, 0.1, () => later++)
      scene.after(fx, 0.5, () => later++)
    })

    run(scene, 1)
    expect(later).toBe(0)
    expect(effect.pending).toBe(0)
    expect(await finished(effect)).toBe(true)
  })

  it('treats a step of no time as no step', () => {
    // The first animation frame after waking can report that no time has passed.
    const scene = createScene()
    play(scene, (fx) => scene.burst(fx, spec(), 20, 4))
    const launched = [...scene.ribbons.nodes]

    scene.step(0)
    expect(scene.time).toBe(0)
    expect([...scene.ribbons.nodes]).toEqual(launched)

    run(scene, 1)
    expect(scene.ribbons.count).toBe(4)
    expect(scene.ribbons.nodes.every(Number.isFinite)).toBe(true)
    expect(scene.ribbons.velocities.every(Number.isFinite)).toBe(true)
    expect(scene.pieces.data.every(Number.isFinite)).toBe(true)
  })

  it('replays identically from the same seed', () => {
    const snapshot = (): number[] => {
      const scene = createScene()
      play(scene, (fx) => scene.burst(fx, spec(), 40, 2))
      run(scene, 1)
      return [...scene.pieces.data.subarray(0, 40 * 6), ...scene.ribbons.nodes.subarray(0, 12)]
    }
    expect(snapshot()).toEqual(snapshot())
  })
})

describe('Scene: sparks', () => {
  /** A burst that stays put, so that only burning out ends it. */
  const still: SparkOptions = { velocity: 0, gravity: 0, lifetime: [0.3, 0.3] }

  it('keeps an effect open through every generation of its sparks', async () => {
    const scene = createScene()
    const kind = resolveSparks({ ...still, then: { ...still, count: 5, then: { ...still, count: 2 } } })
    const effect = play(scene, (fx) => scene.spark(fx, kind, HERE, 1, 0, 0))
    expect(effect.alive).toBe(1)

    run(scene, 0.4)
    expect(scene.sparks.count).toBe(5)
    expect(effect.alive).toBe(5)
    expect(await finished(effect)).toBe(false)

    run(scene, 0.3)
    expect(effect.alive).toBe(10)
    run(scene, 0.4)
    expect(scene.idle).toBe(true)
    expect(await finished(effect)).toBe(true)
  })

  it('streams sparks at the requested rate, each from a place of its own', () => {
    const scene = createScene()
    const kind = resolveSparks({ ...still, lifetime: [60, 60] })
    const wide = { x: [100, 1100], y: [400, 400], z: [0, 0] } as const
    play(scene, (fx) => scene.spark(fx, kind, wide, 0, 40, 1))

    run(scene, 2)
    expect(scene.sparks.count).toBeGreaterThanOrEqual(39)
    expect(scene.sparks.count).toBeLessThanOrEqual(40)
    const xs = new Set<number>()
    for (let i = 0; i < scene.sparks.count; i++) xs.add(scene.sparks.data[i * SPARK_STRIDE])
    expect(xs.size).toBe(scene.sparks.count)
  })

  it('counts only the sparks that fitted in the pool', async () => {
    const scene = createScene()
    const effect = play(scene, (fx) => scene.spark(fx, resolveSparks(still), HERE, 1000, 0, 0))
    expect(effect.alive).toBe(400)
    run(scene, 0.4)
    expect(await finished(effect)).toBe(true)
  })
})

describe('Scene: floaters', () => {
  it('releases some at once and the rest over time, and finishes when the last has gone', async () => {
    const scene = createScene()
    const floaters = resolveFloaters({ kind: 'bubble', rise: [0, 0], turbulence: 0, sway: 0, lifetime: [1, 1] }, HERE)
    const effect = play(scene, (fx) => scene.float(fx, floaters, 3, 10, 0.5))
    expect(scene.floaters.count).toBe(3)

    run(scene, 0.6)
    expect(scene.floaters.count).toBeGreaterThanOrEqual(7)
    expect(scene.floaters.count).toBeLessThanOrEqual(8)
    expect(await finished(effect)).toBe(false)

    run(scene, 1.5)
    expect(scene.idle).toBe(true)
    expect(await finished(effect)).toBe(true)
  })
})

describe('Scene: dusk', () => {
  it('falls while an effect asks for it and lifts once the effect is over', () => {
    const scene = createScene()
    play(scene, (fx) => {
      scene.darken(fx, 0.5)
      scene.spark(fx, resolveSparks({ velocity: 0, gravity: 0, lifetime: [1, 1] }), HERE, 1, 0, 0)
    })

    run(scene, 0.1)
    expect(scene.dusk).toBeGreaterThan(0)
    expect(scene.dusk).toBeLessThan(0.5)
    run(scene, 0.6)
    expect(scene.dusk).toBe(0.5)

    // The spark is gone, but the scene is not idle until the page is light again.
    run(scene, 0.4)
    expect(scene.sparks.count).toBe(0)
    expect(scene.idle).toBe(false)
    run(scene, 0.5)
    expect(scene.dusk).toBe(0)
    expect(scene.idle).toBe(true)
  })

  it('is as dark as the darkest wish, and never more than fully dark', () => {
    const scene = createScene()
    const hold = resolveSparks({ velocity: 0, gravity: 0, lifetime: [60, 60] })
    play(scene, (fx) => {
      scene.darken(fx, 0.3)
      scene.spark(fx, hold, HERE, 1, 0, 0)
    })
    const darker = play(scene, (fx) => {
      scene.darken(fx, 7)
      scene.darken(fx, 0.2)
      scene.spark(fx, hold, HERE, 1, 0, 0)
    })
    expect(darker.dim).toBe(1)

    run(scene, 2)
    expect(scene.dusk).toBe(1)
  })

  it('lifts at once on clear()', () => {
    const scene = createScene()
    play(scene, (fx) => {
      scene.darken(fx, 1)
      scene.spark(fx, resolveSparks({ lifetime: [60, 60] }), HERE, 10, 0, 0)
    })
    run(scene, 1)
    scene.clear()
    expect(scene.dusk).toBe(0)
    expect(scene.idle).toBe(true)
  })
})

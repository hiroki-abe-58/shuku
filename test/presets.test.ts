import { describe, expect, it } from 'vitest'
import { perspectiveScale } from '../src/core/camera'
import { resolveFloaters, resolveSparks } from '../src/core/options'
import type { HanabiStyle } from '../src/presets'
import {
  balloons,
  bubbles,
  cannons,
  comets,
  fireworks,
  hanabi,
  hearts,
  kinpaku,
  kirakira,
  lanterns,
  niagara,
  popper,
  pyro,
  rain,
  sakura,
  senko,
  sparkler,
} from '../src/presets'
import type { Choreography, Range, SparkOptions } from '../src/types'
import { record } from './record'

describe('presets', () => {
  it('let options override their own', () => {
    expect(record(popper({ count: 20, colors: 'neon' })).bursts[0]).toMatchObject({
      count: 20,
      colors: 'neon',
      spread: 42,
    })
    expect(record(rain({ duration: 9 })).emits[0]).toMatchObject({ duration: 9, angle: 270 })
  })

  it('keep their own value when an option is passed as undefined', () => {
    expect(record(popper({ spread: undefined, count: undefined })).bursts[0]).toMatchObject({
      spread: 42,
      count: 110,
    })
    expect(record(sakura({ colors: undefined, shapes: undefined })).emits[0]).toMatchObject({
      colors: 'sakura',
      shapes: 'petal',
    })
    expect(record(kinpaku({ gravity: undefined })).emits[0].gravity).toBe(0.8)
  })

  it('scale with the stage', () => {
    expect(record(rain()).emits[0].rate).toBe(50)
    expect(record(popper()).bursts[0].velocity).toEqual([700, 2560])
  })

  it('fire the first salvo of the cannons at once and time the rest', () => {
    const { bursts, timers } = record(cannons({ rounds: 3 }))
    expect(bursts.map((burst) => burst.angle)).toEqual([60, 120])
    expect(timers.map((timer) => timer.seconds)).toEqual([0.28, 0.56])

    timers[0].step()
    expect(bursts).toHaveLength(4)
  })

  it('launch as many shells as asked, each in colours of the palette', () => {
    const { bursts, timers } = record(fireworks({ shells: 3, colors: ['#111111', '#222222'] }))
    expect(bursts).toHaveLength(1)
    expect(timers.map((timer) => timer.seconds)).toEqual([0.32, 0.64])
    expect(bursts[0].colors).toEqual(['#222222', '#222222', '#222222', '#ffffff'])

    expect(record(fireworks({ shells: 0 }))).toMatchObject({ bursts: [], timers: [] })
  })
})

/** Every kind of spark a set of options leads to: itself, its trail and all it splits into. */
function generations(options: SparkOptions): SparkOptions[] {
  const children = options.then === undefined ? [] : [options.then].flat()
  return [options, ...(options.trail ? generations(options.trail) : []), ...children.flatMap(generations)]
}

const SPARK_PRESETS: Readonly<Record<string, Choreography>> = {
  hanabi: hanabi(),
  senko: senko(),
  sparkler: sparkler(),
  pyro: pyro(),
  niagara: niagara(),
  comets: comets(),
  kirakira: kirakira(),
}

const FLOATER_PRESETS: Readonly<Record<string, Choreography>> = {
  balloons: balloons(),
  bubbles: bubbles(),
  lanterns: lanterns(),
  hearts: hearts(),
}

/** Plays a preset and every timer it sets, as often as they keep setting more. */
function playThrough(preset: Choreography) {
  const notes = record(preset)
  for (let next = 0; next < notes.timers.length; next++) notes.timers[next].step()
  return notes
}

describe('presets of light', () => {
  it.each(Object.entries(SPARK_PRESETS))('%s launches only sparks, with options the scene accepts', (_, preset) => {
    const { sparks, bursts, emits, floaters } = playThrough(preset)
    expect(sparks.length).toBeGreaterThan(0)
    expect([bursts, emits, floaters]).toEqual([[], [], []])
    for (const options of sparks) expect(() => resolveSparks(options)).not.toThrow()
  })

  it('darken the page for fire, and leave it alone for glints', () => {
    for (const name of ['hanabi', 'senko', 'sparkler', 'pyro', 'niagara', 'comets']) {
      expect(record(SPARK_PRESETS[name]).dims[0], name).toBeGreaterThan(0)
    }
    expect(record(kirakira()).dims).toEqual([0])
    expect(record(pyro({ dim: 0 })).dims).toEqual([0])
    expect(record(senko({ dim: 0.2 })).dims).toEqual([0.2])
  })

  it('hanabi fires as many shells as asked, the first at once', () => {
    const { sparks, timers } = record(hanabi({ shells: 4, interval: 0.25 }))
    expect(sparks).toHaveLength(1)
    expect(timers.map((timer) => timer.seconds)).toEqual([0.25, 0.5, 0.75])
    expect(record(hanabi({ shells: 0 })).sparks).toEqual([])
  })

  it('hanabi throws each shell just hard enough to burst where it is meant to', () => {
    // With every draw at 0.5 the burst point is the middle of its range.
    const [shell] = record(hanabi({ shells: 1 })).sparks
    const kind = resolveSparks(shell)
    const origin = shell.origin as { x: number; y: number; z: number }
    expect(origin.y).toBeGreaterThan(1)
    expect(kind.drag).toBe(0)
    expect(kind.lifetime[0]).toBe(kind.lifetime[1])

    // How far up the screen its whole life under gravity alone takes it, in stage
    // heights: further off, the same climb covers less of the screen.
    const up = Math.sin(kind.angle) * kind.velocity[0]
    const time = kind.lifetime[0]
    const climbed = ((up * time - (kind.gravity * time * time) / 2) * perspectiveScale(origin.z)) / 800
    expect(origin.y - climbed).toBeCloseTo(0.28, 2)
    // It is still rising when it bursts, but has all but stopped.
    expect(up - kind.gravity * time).toBeGreaterThan(0)
    expect(up - kind.gravity * time).toBeLessThan(up * 0.2)
  })

  it('hanabi bursts at once where an origin is given', () => {
    const [shell] = record(hanabi({ shells: 1, origin: { x: 0.3, y: 0.2 } })).sparks
    expect(shell).toMatchObject({ origin: { x: 0.3, y: 0.2 }, count: 1, velocity: 0, lifetime: [0, 0] })
    expect(shell.trail).toBeUndefined()
  })

  it('hanabi draws every style from the colours it is given', () => {
    const styles: HanabiStyle[] = ['kiku', 'botan', 'yanagi', 'yashi', 'senrin', 'dosei', 'heart', 'tenmetsu']
    for (const style of styles) {
      const [shell] = record(hanabi({ shells: 1, styles: style, colors: ['#123456'] })).sparks
      const burst = generations(shell).slice(1)
      expect(burst.length, style).toBeGreaterThan(1)
      expect(() => resolveSparks(shell), style).not.toThrow()
      // Gold, silver and white are the maker's own; every other colour is the caller's.
      const asked = burst.flatMap((options) => (Array.isArray(options.colors) ? options.colors : []))
      expect(asked.filter((color) => /^#(?!ff|df)/.test(color)).every((color) => color === '#123456'), style).toBe(true)
    }
    expect(() => record(hanabi({ styles: [] }))).toThrow(/needs colours and styles/)
    expect(() => record(hanabi({ colors: [] }))).toThrow(/needs colours and styles/)
  })

  it('senko burns through its stages in order, within the time it is given', () => {
    const { sparks, timers } = record(senko({ duration: 10 }))
    // The bead is lit at once and lasts the whole burn.
    expect(sparks).toHaveLength(1)
    expect(sparks[0]).toMatchObject({ count: 1, lifetime: [10, 10] })
    const starts = timers.map((timer) => timer.seconds)
    expect(starts).toEqual([...starts].sort((a, b) => a - b))
    for (const timer of timers) timer.step()
    for (const [index, stage] of sparks.slice(1).entries()) {
      expect(starts[index] + (stage.duration ?? 0)).toBeLessThanOrEqual(10)
    }
  })

  it('senko and sparkler refuse a burn that never ends', () => {
    // The point of fire at their heart is a single spark, which would never burn out.
    for (const preset of [senko, sparkler]) {
      expect(() => record(preset({ duration: Infinity }))).toThrow(/needs a finite duration/)
      expect(() => record(preset({ duration: Number.NaN }))).toThrow(/needs a finite duration/)
    }
  })

  it('scale with the options that size them', () => {
    const small = record(sparkler({ scale: 0.5 })).sparks
    const large = record(sparkler({ scale: 2 })).sparks
    expect((large[0].size as number) / (small[0].size as number)).toBe(4)
    expect(large[1].velocity).toEqual((small[1].velocity as Range).map((speed) => speed * 4))

    expect(record(pyro({ jets: 5 })).sparks).toHaveLength(5)
    expect(record(comets({ count: 3 })).timers).toHaveLength(2)
    expect(record(kirakira()).sparks[0].velocity).toEqual([0, 0])
    expect(record(kirakira({ origin: { x: 0.5, y: 0.5 }, radius: 50 })).sparks[0].velocity).not.toEqual([0, 0])
  })

  it('niagara hangs a strand every so often along the width of the stage', () => {
    const strands = record(niagara()).sparks
    expect(strands).toHaveLength(37)
    const xs = strands.map((strand) => (strand.origin as { x: number }).x)
    expect(Math.min(...xs)).toBeGreaterThan(0.06)
    expect(Math.max(...xs)).toBeLessThan(0.94)
  })
})

describe('presets of air', () => {
  it.each(Object.entries(FLOATER_PRESETS))('%s releases only floaters, with options the scene accepts', (_, preset) => {
    const { floaters, sparks, bursts, emits } = playThrough(preset)
    expect(floaters).toHaveLength(1)
    expect([sparks, bursts, emits]).toEqual([[], [], []])
    expect(() => resolveFloaters(floaters[0], { x: [0, 0], y: [0, 0], z: [0, 0] })).not.toThrow()
  })

  it('let options override their own, and keep their own for undefined', () => {
    expect(record(balloons({ rate: 2, colors: 'neon' })).floaters[0]).toMatchObject({
      kind: 'balloon',
      rate: 2,
      colors: 'neon',
    })
    expect(record(bubbles({ size: undefined })).floaters[0].size).toEqual([22, 70])
    expect(record(hearts({ shapes: ['star', '🎉'] })).floaters[0]).toMatchObject({ kind: 'shape', shapes: ['star', '🎉'] })
  })

  it('only the lanterns darken the page', () => {
    expect(record(lanterns()).dims).toEqual([0.6])
    expect(record(lanterns({ dim: 0 })).dims).toEqual([0])
    expect(record(lanterns({ dim: 0.3 })).floaters[0]).not.toHaveProperty('dim')
    expect(record(balloons()).dims).toEqual([])
  })

  it('rise at a speed that suits the height of the stage', () => {
    expect(record(balloons()).floaters[0].rise).toEqual([128, 208])
  })
})

import { describe, expect, it } from 'vitest'
import { cannons, fireworks, kinpaku, popper, rain, sakura } from '../src/presets'
import type { BurstOptions, Choreography, Composer, EmitOptions } from '../src/types'

/** Plays a preset against a composer that only takes notes. Timers are noted, not run. */
function record(preset: Choreography) {
  const bursts: BurstOptions[] = []
  const emits: EmitOptions[] = []
  const timers: { seconds: number; step: () => void }[] = []
  const fx: Composer = {
    burst: (options = {}) => void bursts.push(options),
    emit: (options = {}) => void emits.push(options),
    after: (seconds, step) => void timers.push({ seconds, step }),
    random: () => 0.5,
    width: 1000,
    height: 800,
  }
  preset(fx)
  return { bursts, emits, timers }
}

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

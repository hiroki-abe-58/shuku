import type {
  BurstOptions,
  Choreography,
  Composer,
  EmitOptions,
  FloatersOptions,
  SparksOptions,
} from '../src/types'

/**
 * Plays a preset against a composer that only takes notes. Timers are noted,
 * not run: call `step` of one to see what it would launch.
 */
export function record(preset: Choreography, random: () => number = () => 0.5) {
  const bursts: BurstOptions[] = []
  const emits: EmitOptions[] = []
  const sparks: SparksOptions[] = []
  const floaters: FloatersOptions[] = []
  const dims: number[] = []
  const timers: { seconds: number; step: () => void }[] = []
  const fx: Composer = {
    burst: (options = {}) => void bursts.push(options),
    emit: (options = {}) => void emits.push(options),
    sparks: (options = {}) => void sparks.push(options),
    floaters: (options = {}) => void floaters.push(options),
    dim: (amount) => void dims.push(amount),
    after: (seconds, step) => void timers.push({ seconds, step }),
    random,
    width: 1000,
    height: 800,
  }
  preset(fx)
  return { bursts, emits, sparks, floaters, dims, timers }
}

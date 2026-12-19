import type { Range } from './math'
import type { MaterialName } from '../types'

/** Material ids, as the renderers receive them, are indices into this list. */
export const MATERIALS: readonly MaterialName[] = ['paper', 'foil', 'holo', 'glitter']

export const materialId = (name: MaterialName): number => {
  const id = MATERIALS.indexOf(name)
  if (id < 0) throw new TypeError(`shuku: unknown material "${name}"`)
  return id
}

interface Flight {
  /** Air resistance relative to tissue paper. Film is denser, so it drops faster. */
  drag: number
  /** Natural tumble rate in rad/s while falling. */
  tumble: Range
  /** How strongly the piece turns broadside to the airflow, which makes it rock rather than spin. */
  align: Range
}

/** Tissue paper floats and rocks; metallised film is heavier and spins hard. */
export const FLIGHT: readonly Flight[] = [
  { drag: 1, tumble: [3, 9], align: [0.12, 0.4] },
  { drag: 0.82, tumble: [6, 15], align: [0.04, 0.2] },
  { drag: 0.85, tumble: [5, 13], align: [0.05, 0.22] },
  { drag: 0.9, tumble: [4, 11], align: [0.08, 0.3] },
]

import { palettes } from './palettes'
import * as presets from './presets'
import { defineShape } from './shapes/registry'
import { Stage, createStage } from './stage'
import type { BurstOptions, Choreography, EmitOptions, Handle, StageOptions } from './types'

let stage: Stage | null = null
let config: StageOptions = {}

/** The shared full-viewport stage, created on first use. */
const defaultStage = (): Stage => (stage ??= new Stage(config))

/** Turns a preset into a function that plays it on the shared stage. */
const onDefaultStage =
  <Options>(preset: (options?: Options) => Choreography) =>
  (options?: Options): Handle =>
    defaultStage().play(preset(options))

/**
 * Launches a burst of confetti over the page.
 *
 * ```ts
 * shuku()
 * button.onclick = (event) => shuku({ origin: event, ribbons: 6 })
 * await shuku.fireworks().done
 * ```
 */
export const shuku = Object.assign(
  (options?: BurstOptions): Handle => defaultStage().burst(options),
  {
    /** Launches a steady stream. */
    emit: (options?: EmitOptions): Handle => defaultStage().emit(options),
    /** Runs a choreography on the shared stage. */
    play: (choreography: Choreography): Handle => defaultStage().play(choreography),

    popper: onDefaultStage(presets.popper),
    cannons: onDefaultStage(presets.cannons),
    fireworks: onDefaultStage(presets.fireworks),
    rain: onDefaultStage(presets.rain),
    fountain: onDefaultStage(presets.fountain),
    sakura: onDefaultStage(presets.sakura),
    kinpaku: onDefaultStage(presets.kinpaku),

    hanabi: onDefaultStage(presets.hanabi),
    senko: onDefaultStage(presets.senko),
    sparkler: onDefaultStage(presets.sparkler),
    pyro: onDefaultStage(presets.pyro),
    niagara: onDefaultStage(presets.niagara),
    comets: onDefaultStage(presets.comets),
    kirakira: onDefaultStage(presets.kirakira),

    balloons: onDefaultStage(presets.balloons),
    bubbles: onDefaultStage(presets.bubbles),
    lanterns: onDefaultStage(presets.lanterns),
    hearts: onDefaultStage(presets.hearts),

    /** Removes everything on the shared stage at once. */
    clear: (): void => stage?.clear(),
    /** Sets options for the shared stage. It is rebuilt, so anything in the air is removed. */
    configure(options: StageOptions): void {
      stage?.destroy()
      stage = null
      config = { ...config, ...options }
    },

    createStage,
    defineShape,
    palettes,
    presets,
  },
)

export default shuku
export { createStage, defineShape, palettes, presets }
export type { Stage }
export type { ShapeSource } from './shapes/registry'
export type {
  CannonsOptions,
  CometsOptions,
  FireworksOptions,
  HanabiOptions,
  HanabiStyle,
  KirakiraOptions,
  LanternsOptions,
  NiagaraOptions,
  PyroOptions,
  SenkoOptions,
  SparklerOptions,
} from './presets'
export type {
  BuiltinShape,
  BurstOptions,
  Choreography,
  ClientPoint,
  Composer,
  EmitOptions,
  FloaterKind,
  FloatersOptions,
  Handle,
  Many,
  MaterialName,
  Origin,
  OriginArea,
  PaletteName,
  Range,
  ShapeName,
  SparkLook,
  SparkOptions,
  SparkPattern,
  SparksOptions,
  SpawnOptions,
  SplitOptions,
  StageOptions,
  TrailOptions,
} from './types'

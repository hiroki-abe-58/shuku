import type { PieceStore } from '../core/pieces'
import type { RibbonStore } from '../core/ribbons'

/** Everything a renderer needs to draw one frame. */
export interface Frame {
  readonly pieces: PieceStore
  readonly ribbons: RibbonStore
  /** Stage size in CSS pixels. The canvas backing store is `pixelRatio` times larger. */
  readonly width: number
  readonly height: number
  readonly pixelRatio: number
}

/** Strength of each optional effect; 0 turns it off. */
export interface RenderSettings {
  readonly shadows: number
  readonly glints: number
  readonly depthOfField: number
  readonly motionBlur: number
}

export interface Renderer {
  render(frame: Frame): void
  /**
   * Frees what the renderer holds. `discardCanvas` says that the canvas goes
   * with it; otherwise it must stay fit for whoever draws on it next.
   */
  dispose(discardCanvas: boolean): void
}

const normalize = (v: readonly number[]): readonly number[] => {
  const length = Math.hypot(...v)
  return v.map((component) => component / length)
}

/** Direction towards the main light: above, left of and in front of the stage. */
export const KEY_LIGHT = normalize([-0.45, -0.75, 0.6])
/** Direction towards a weaker light on the right that lifts the shadow side. */
export const FILL_LIGHT = normalize([0.6, 0.1, 0.55])

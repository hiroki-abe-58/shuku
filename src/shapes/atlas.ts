import type { Shape } from './registry'

/** Edge length, in texels, of the square tile each shape is rasterised into. */
export const TILE_SIZE = 256

/**
 * A tile is this much larger than the shape drawn in it. The transparent
 * margin is what lets a renderer blur a shape without clipping it.
 */
export const TILE_PAD = 1.6

/** Draws a shape, white if it is to be tinted, into a fresh `size`-pixel tile. */
export function rasterize(shape: Shape, size: number = TILE_SIZE): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('shuku: 2D canvas is unavailable')

  ctx.translate(size / 2, size / 2)
  ctx.fillStyle = '#fff'
  shape.paint(ctx, size / TILE_PAD)
  return canvas
}

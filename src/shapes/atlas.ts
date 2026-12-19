import type { Shape } from './registry'

/** Edge length, in texels, of the square tile each shape is rasterised into. */
export const TILE_SIZE = 256

/**
 * A tile is this much larger than the shape drawn in it. The transparent
 * margin is what lets a renderer blur a shape without clipping it.
 */
export const TILE_PAD = 1.6

/**
 * How the tile of a tinted shape is read: white takes the colour of the piece,
 * and black is the bare core of the sheet, as a torn edge shows it.
 */
export const DYED = '#fff'
export const BARE = '#000'

/** Draws a shape, dyed all over unless it paints otherwise, into a fresh `size`-pixel tile. */
export function rasterize(shape: Shape, size: number = TILE_SIZE): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('shuku: 2D canvas is unavailable')

  ctx.translate(size / 2, size / 2)
  ctx.fillStyle = DYED
  shape.paint(ctx, size / TILE_PAD)
  return canvas
}

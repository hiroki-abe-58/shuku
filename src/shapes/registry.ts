import type { Range } from '../core/math'
import { toRange } from '../core/math'
import type { BuiltinShape } from '../types'
import { BARE } from './atlas'
import type { TornCut, TornStyle } from './torn'
import { tornCuts } from './torn'

type Paintable = HTMLImageElement | HTMLCanvasElement | ImageBitmap | OffscreenCanvas

/** What a custom shape is cut from. */
export type ShapeSource =
  | {
      /** SVG path data. It is filled with the piece colour. */
      path: string
      /** The path's coordinate system as `[x, y, width, height]`. Default `[0, 0, 24, 24]`. */
      viewBox?: readonly [x: number, y: number, width: number, height: number]
      /** Short edge / long edge of the piece. Default `1`. */
      aspect?: number | Range
    }
  | {
      /** Text or emoji. */
      text: string
      /** CSS font-family. Default `system-ui`. */
      fontFamily?: string
      /** Default `700`. */
      fontWeight?: string | number
      /** Fill with the piece colour instead of keeping the glyph's own. Default: off for emoji. */
      tint?: boolean
    }
  | {
      /** An already loaded image, canvas or bitmap. */
      image: Paintable
      /** Use the image as a mask filled with the piece colour. Default `false`. */
      tint?: boolean
    }

interface ShapeDef {
  /** Tinted shapes are a mask filled with the piece colour; others keep their own colours. */
  readonly tint: boolean
  /** Short edge / long edge of pieces cut in this shape. */
  readonly aspect: Range
  /** The outline in the unit box (-1..1) of a vector shape, or null for a bitmap. */
  outline(): Path2D | null
  /**
   * Paints the shape into a `box`-sized square centred on the origin. The fill
   * style it starts with is `DYED`; see there for how a tinted shape is read.
   */
  paint(ctx: CanvasRenderingContext2D, box: number): void
}

export interface Shape extends ShapeDef {
  /** The layer of the shape's tile. */
  readonly id: number
  /** The name it was asked for by, which the variants of one shape share. */
  readonly name: string
}

const SQUARE: Range = [1, 1]
const EMOJI_FONTS = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "Twemoji Mozilla"'
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u

/** A path that is traced the first time it is asked for. */
function lazyPath(trace: (path: Path2D) => void): () => Path2D {
  let cached: Path2D | undefined
  return () => {
    if (!cached) {
      cached = new Path2D()
      trace(cached)
    }
    return cached
  }
}

function vector(trace: (path: Path2D) => void, aspect: Range = SQUARE): ShapeDef {
  const outline = lazyPath(trace)
  return {
    tint: true,
    aspect,
    outline,
    paint(ctx, box) {
      ctx.scale(box / 2, box / 2)
      ctx.fill(outline())
    },
  }
}

function bitmap(tint: boolean, draw: ShapeDef['paint']): ShapeDef {
  return {
    tint,
    aspect: SQUARE,
    outline: () => null,
    paint(ctx, box) {
      draw(ctx, box)
      if (!tint) return
      // A tinted bitmap is a stencil. Whatever colours it came in, dye all of it.
      ctx.globalCompositeOperation = 'source-in'
      ctx.fillRect(-box, -box, box * 2, box * 2)
    },
  }
}

/** Pieces of one cut still differ a little in how wide they are. */
const TORN_STRETCH: Range = [0.85, 1.15]

function torn(cut: TornCut): ShapeDef {
  const paper = lazyPath((path) => polygon(path, cut.paper))
  const dye = lazyPath((path) => polygon(path, cut.dye))
  const margin = lazyPath((path) => {
    path.addPath(paper())
    path.addPath(dye())
  })
  return {
    tint: true,
    aspect: [cut.aspect * TORN_STRETCH[0], Math.min(cut.aspect * TORN_STRETCH[1], 1)],
    outline: paper,
    paint(ctx, box) {
      ctx.scale(box / 2, box / 2)
      // The dyed face and the bare margin share no area, so their coverage is
      // added. Painting one over the other would leave a pale seam wherever
      // the dye runs right up to the edge of the sheet.
      ctx.globalCompositeOperation = 'lighter'
      ctx.fill(dye())
      ctx.fillStyle = BARE
      ctx.fill(margin(), 'evenodd')
    },
  }
}

function roundedRect(path: Path2D, radius: number): void {
  const edge = 1 - radius
  path.moveTo(-edge, -1)
  path.lineTo(edge, -1)
  path.quadraticCurveTo(1, -1, 1, -edge)
  path.lineTo(1, edge)
  path.quadraticCurveTo(1, 1, edge, 1)
  path.lineTo(-edge, 1)
  path.quadraticCurveTo(-1, 1, -1, edge)
  path.lineTo(-1, -edge)
  path.quadraticCurveTo(-1, -1, -edge, -1)
  path.closePath()
}

function polygon(path: Path2D, points: readonly (readonly [number, number])[]): void {
  points.forEach(([x, y], index) => (index ? path.lineTo(x, y) : path.moveTo(x, y)))
  path.closePath()
}

function star(path: Path2D): void {
  const inner = 0.44
  // A five-pointed star reaches further up than down; nudge it to sit centred.
  const shift = 0.095
  const points = Array.from({ length: 10 }, (_, index) => {
    const radius = index % 2 ? inner : 1
    const angle = -Math.PI / 2 + (index * Math.PI) / 5
    return [Math.cos(angle) * radius, Math.sin(angle) * radius + shift] as const
  })
  polygon(path, points)
}

function heart(path: Path2D): void {
  path.moveTo(0, 0.95)
  path.bezierCurveTo(-0.2, 0.75, -1, 0.3, -1, -0.35)
  path.bezierCurveTo(-1, -0.75, -0.75, -0.95, -0.5, -0.95)
  path.bezierCurveTo(-0.25, -0.95, -0.05, -0.8, 0, -0.55)
  path.bezierCurveTo(0.05, -0.8, 0.25, -0.95, 0.5, -0.95)
  path.bezierCurveTo(0.75, -0.95, 1, -0.75, 1, -0.35)
  path.bezierCurveTo(1, 0.3, 0.2, 0.75, 0, 0.95)
  path.closePath()
}

/** A cherry-blossom petal lying along the x axis, notched tip to the left. */
function petal(path: Path2D): void {
  path.moveTo(1, 0)
  path.bezierCurveTo(0.5, -0.85, -0.4, -0.95, -0.92, -0.38)
  path.quadraticCurveTo(-1.02, -0.2, -0.74, 0)
  path.quadraticCurveTo(-1.02, 0.2, -0.92, 0.38)
  path.bezierCurveTo(-0.4, 0.95, 0.5, 0.85, 1, 0)
  path.closePath()
}

/** Scraps torn off a sheet by hand: three to six tears, no two pieces alike. */
const SCRAPS: TornStyle = { variants: 9, sides: [3, 4, 4, 5, 5, 6], aspect: [0.55, 0.95], rough: 0.06, bare: 0.2 }
/** Long, narrow strips, as paper gives when it is torn along its grain. */
const SLIVERS: TornStyle = { variants: 5, sides: [4, 5, 5, 6, 6], aspect: [0.22, 0.36], rough: 0.05, bare: 0.3 }

/**
 * The built-in shapes and their variants. They are made on first use, so a
 * shape that is never asked for costs neither time nor a tile.
 */
const BUILTIN: Record<BuiltinShape, () => readonly ShapeDef[]> = {
  torn: () => tornCuts(SCRAPS, 1).map(torn),
  sliver: () => tornCuts(SLIVERS, 2).map(torn),
  rect: () => [vector((path) => roundedRect(path, 0.16), [0.5, 0.72])],
  square: () => [vector((path) => roundedRect(path, 0.14), [0.92, 1])],
  strip: () => [vector((path) => roundedRect(path, 0.1), [0.16, 0.26])],
  circle: () => [vector((path) => path.arc(0, 0, 1, 0, Math.PI * 2))],
  triangle: () => [vector((path) => polygon(path, [[0, -0.92], [1, 0.8], [-1, 0.8]]), [0.82, 0.92])],
  diamond: () => [vector((path) => polygon(path, [[0, -1], [1, 0], [0, 1], [-1, 0]]), [0.6, 0.74])],
  star: () => [vector(star)],
  heart: () => [vector(heart, [0.9, 1])],
  petal: () => [vector(petal, [0.6, 0.76])],
}

const isBuiltin = (name: string): name is BuiltinShape =>
  Object.prototype.hasOwnProperty.call(BUILTIN, name)

function fromSource(source: ShapeSource): ShapeDef {
  if ('path' in source) {
    const [x, y, width, height] = source.viewBox ?? [0, 0, 24, 24]
    const scale = 2 / Math.max(width, height)
    const fit = [scale, 0, 0, scale, -(x + width / 2) * scale, -(y + height / 2) * scale]
    return vector(
      (path) => path.addPath(new Path2D(source.path), new DOMMatrix(fit)),
      toRange(source.aspect ?? 1),
    )
  }

  if ('text' in source) {
    const { text, fontFamily = 'system-ui', fontWeight = 700 } = source
    return bitmap(source.tint ?? !EMOJI.test(text), (ctx, box) => {
      const measure = (px: number): TextMetrics => {
        ctx.font = `${fontWeight} ${px}px ${fontFamily}, ${EMOJI_FONTS}, sans-serif`
        return ctx.measureText(text)
      }
      const inkWidth = (m: TextMetrics): number => m.actualBoundingBoxLeft + m.actualBoundingBoxRight
      const inkHeight = (m: TextMetrics): number =>
        m.actualBoundingBoxAscent + m.actualBoundingBoxDescent

      const probe = measure(100)
      const metrics = measure((100 * box) / Math.max(inkWidth(probe), inkHeight(probe), 1))
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      ctx.fillText(
        text,
        (metrics.actualBoundingBoxLeft - metrics.actualBoundingBoxRight) / 2,
        (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2,
      )
    })
  }

  const { image } = source
  return bitmap(source.tint ?? false, (ctx, box) => {
    const width = 'naturalWidth' in image ? image.naturalWidth : image.width
    const height = 'naturalHeight' in image ? image.naturalHeight : image.height
    const scale = box / Math.max(width, height, 1)
    ctx.drawImage(image, (-width * scale) / 2, (-height * scale) / 2, width * scale, height * scale)
  })
}

const shapes: Shape[] = []
const byName = new Map<string, readonly Shape[]>()

function register(name: string, defs: readonly ShapeDef[]): readonly Shape[] {
  const variants = defs.map((def) => {
    const shape: Shape = { id: shapes.length, name, ...def }
    shapes.push(shape)
    return shape
  })
  byName.set(name, variants)
  return variants
}

/** Every shape in use so far, variant by variant; a shape's `id` is its index here. */
export const allShapes = (): readonly Shape[] => shapes

/**
 * Looks up the variants of a shape by name: one, or several for a shape that
 * comes out different every time. Unknown names become text shapes, so emoji
 * need no setup.
 */
export function resolveShape(name: string): readonly Shape[] {
  return (
    byName.get(name) ??
    register(name, isBuiltin(name) ? BUILTIN[name]() : [fromSource({ text: name })])
  )
}

/**
 * Registers a custom shape under `name` so it can be listed in `shapes`.
 * Returns the name for convenience.
 */
export function defineShape(name: string, source: ShapeSource): string {
  if (byName.has(name) || isBuiltin(name)) throw new Error(`shuku: shape "${name}" is already defined`)
  register(name, [fromSource(source)])
  return name
}

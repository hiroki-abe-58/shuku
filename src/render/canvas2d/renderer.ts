import { perspectiveScale } from '../../core/camera'
import * as F from '../../core/floaters'
import { FLOATER_LOOKS } from '../../core/floaters'
import { smoothstep } from '../../core/math'
import * as P from '../../core/pieces'
import * as R from '../../core/ribbons'
import * as S from '../../core/sparks'
import { SPARK_LOOKS } from '../../core/sparks'
import { TILE_PAD, rasterize } from '../../shapes/atlas'
import type { Shape } from '../../shapes/registry'
import { allShapes } from '../../shapes/registry'
import type { Frame, Renderer } from '../renderer'
import { FILL_LIGHT, KEY_LIGHT, NIGHT } from '../renderer'

/** Bitmap shapes are small on screen; a modest tile keeps tinting them cheap. */
const BITMAP_TILE = 96
const PAPER = 0
const FOIL = 1
const HOLO = 2
const SPARK = SPARK_LOOKS.indexOf('spark')
const STAR = SPARK_LOOKS.indexOf('star')

const [keyX, keyY, keyZ] = KEY_LIGHT
/** Halfway between the key light and a viewer looking straight at the stage. */
const halfLength = Math.hypot(keyX, keyY, keyZ + 1)
const halfX = keyX / halfLength
const halfY = keyY / halfLength
const halfZ = (keyZ + 1) / halfLength

const channel = (value: number): number => Math.round(Math.min(Math.max(value, 0), 1) * 255)

/**
 * One flat colour for a whole face: the per-pixel lighting of the WebGL
 * renderer, evaluated once at the normal `(nx, ny, nz)`.
 */
function faceColor(r: number, g: number, b: number, material: number, nx: number, ny: number, nz: number): string {
  const back = nz < 0
  if (back) {
    nx = -nx
    ny = -ny
    nz = -nz
  }
  const ndl = nx * keyX + ny * keyY + nz * keyZ

  if (material === PAPER) {
    if (back) {
      r += (1 - r) * 0.14
      g += (1 - g) * 0.14
      b += (1 - b) * 0.14
    }
    const lit =
      0.6 + 0.46 * smoothstep(-0.55, 0.9, ndl) + Math.max(nx * FILL_LIGHT[0] + ny * FILL_LIGHT[1] + nz * FILL_LIGHT[2], 0) * 0.1
    return `rgb(${channel(r * lit)},${channel(g * lit)},${channel(b * lit)})`
  }

  // The view direction is (0, 0, 1), so the reflection is 2·nz·n − view.
  const rx = 2 * nz * nx
  const ry = 2 * nz * ny
  const rz = 2 * nz * nz - 1
  const ceiling = smoothstep(-0.45, 0.85, -ry)
  const room =
    0.44 + 0.56 * ceiling * ceiling + smoothstep(0.8, 0.97, rx * keyX + ry * keyY + rz * keyZ) * 1.5
  const gleam = Math.max(nx * halfX + ny * halfY + nz * halfZ, 0) ** 90

  if (material === FOIL && back) {
    r += (0.86 - r) * 0.45
    g += (0.88 - g) * 0.45
    b += (0.92 - b) * 0.45
  }
  if (material === HOLO) {
    const sweep = (rx * 0.9 + ry * 0.7 + rz * 0.4) * 1.7
    const tint = 0.3 + 0.45 * Math.min(room, 1.4)
    const wave = (shift: number): number => 0.5 + 0.5 * Math.cos(6.28318 * (sweep + shift))
    r = (0.82 + (r - 0.82) * 0.25) * room * 0.6 + wave(0) * tint
    g = (0.85 + (g - 0.85) * 0.25) * room * 0.6 + wave(0.33) * tint
    b = (0.9 + (b - 0.9) * 0.25) * room * 0.6 + wave(0.67) * tint
    return `rgb(${channel(r + gleam)},${channel(g + gleam)},${channel(b + gleam)})`
  }
  const shine = gleam * 1.6
  return `rgb(${channel(r * room + shine)},${channel(g * room + shine)},${channel(b * room + shine)})`
}

/**
 * The fallback for browsers without WebGL2. Pieces still tumble in 3D and are
 * lit, but each face is one flat colour: there is no blur, no glint, and a torn
 * piece keeps its outline but not the bare paper along it. Sparks are plain
 * strokes without a glow, and floaters are flat cut-outs.
 */
export class Canvas2DRenderer implements Renderer {
  private readonly ctx: CanvasRenderingContext2D
  private readonly tiles = new Map<number, HTMLCanvasElement>()
  private readonly frames = new Float32Array(R.RIBBON_NODES * R.FRAME_FLOATS)
  private scratch: CanvasRenderingContext2D | null = null

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('shuku: this canvas cannot provide a 2D context')
    this.ctx = ctx
  }

  render(frame: Frame): void {
    const { ctx } = this
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    if (frame.dusk > 0) {
      ctx.fillStyle = `rgba(${NIGHT.map(channel).join(',')},${frame.dusk})`
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    }
    this.drawRibbons(frame)
    this.drawFloaters(frame)
    this.drawPieces(frame)
    this.drawSparks(frame)
  }

  dispose(): void {
    this.tiles.clear()
    this.scratch = null
  }

  private drawPieces(frame: Frame): void {
    const { ctx } = this
    const { data, count } = frame.pieces
    const order = frame.pieces.depthOrder()
    const shapes = allShapes()
    const centerX = frame.width / 2
    const centerY = frame.height / 2

    for (let i = 0; i < count; i++) {
      const o = order[i] * P.PIECE_STRIDE
      const qx = data[o + P.QX]
      const qy = data[o + P.QY]
      const qz = data[o + P.QZ]
      const qw = data[o + P.QW]
      const scale = perspectiveScale(data[o + P.PZ])
      const halfWidth = data[o + P.HW] * scale * frame.pixelRatio
      const halfHeight = data[o + P.HH] * scale * frame.pixelRatio

      // A rotated rectangle projects to a parallelogram, which is exactly what
      // an affine transform draws: its columns are the piece's two axes on screen.
      ctx.setTransform(
        (1 - 2 * (qy * qy + qz * qz)) * halfWidth,
        2 * (qx * qy + qw * qz) * halfWidth,
        2 * (qx * qy - qw * qz) * halfHeight,
        (1 - 2 * (qx * qx + qz * qz)) * halfHeight,
        (centerX + (data[o + P.PX] - centerX) * scale) * frame.pixelRatio,
        (centerY + (data[o + P.PY] - centerY) * scale) * frame.pixelRatio,
      )
      ctx.globalAlpha = data[o + P.ALPHA]

      const shape = shapes[data[o + P.SHAPE]]
      const color = faceColor(
        data[o + P.RED],
        data[o + P.GREEN],
        data[o + P.BLUE],
        data[o + P.MATERIAL],
        2 * (qx * qz + qw * qy),
        2 * (qy * qz - qw * qx),
        1 - 2 * (qx * qx + qy * qy),
      )
      this.drawShape(shape, color)
    }
  }

  /** Draws a shape in the unit box of the current transform. */
  private drawShape(shape: Shape, color: string): void {
    const { ctx } = this
    const outline = shape.outline()
    if (outline) {
      ctx.fillStyle = color
      ctx.fill(outline)
    } else {
      ctx.drawImage(shape.tint ? this.tinted(shape, color) : this.tile(shape), -TILE_PAD, -TILE_PAD, TILE_PAD * 2, TILE_PAD * 2)
    }
  }

  /** Sparks as plain strokes: a line for a streak, a cross for a star, a circle for a ring. */
  private drawSparks(frame: Frame): void {
    const { ctx } = this
    const { count } = frame.sparks
    if (count === 0) return
    const { data, kinds } = frame.sparks
    const centerX = frame.width / 2
    const centerY = frame.height / 2
    ctx.setTransform(frame.pixelRatio, 0, 0, frame.pixelRatio, 0, 0)
    ctx.lineCap = 'round'

    for (let i = 0; i < count; i++) {
      const o = i * S.SPARK_STRIDE
      const glow = Math.min(data[o + S.GLOW], 1)
      if (glow < 0.02) continue
      const { look, streak } = kinds[i]
      const scale = perspectiveScale(data[o + S.PZ])
      const x = centerX + (data[o + S.PX] - centerX) * scale
      const y = centerY + (data[o + S.PY] - centerY) * scale
      const span = data[o + S.SPAN] * scale

      ctx.globalAlpha = glow
      ctx.strokeStyle = `rgb(${channel(data[o + S.RED])},${channel(data[o + S.GREEN])},${channel(data[o + S.BLUE])})`
      ctx.beginPath()
      if (look === SPARK) {
        ctx.lineWidth = span
        ctx.moveTo(x - data[o + S.VX] * streak * scale, y - data[o + S.VY] * streak * scale)
        ctx.lineTo(x, y)
      } else if (look === STAR) {
        ctx.lineWidth = Math.max(span * 0.06, 1)
        ctx.moveTo(x - span / 2, y)
        ctx.lineTo(x + span / 2, y)
        ctx.moveTo(x, y - span / 2)
        ctx.lineTo(x, y + span / 2)
      } else {
        ctx.lineWidth = Math.max(span * 0.04, 1)
        ctx.arc(x, y, span * 0.42, 0, Math.PI * 2)
      }
      ctx.stroke()
    }
  }

  /**
   * Floaters as flat cut-outs: a balloon is an oval with a string, a bubble a
   * circle of thin line, a lantern a block of warm colour.
   */
  private drawFloaters(frame: Frame): void {
    const { ctx } = this
    const { data, count } = frame.floaters
    const order = frame.floaters.depthOrder()
    const shapes = allShapes()
    const centerX = frame.width / 2
    const centerY = frame.height / 2

    for (let i = 0; i < count; i++) {
      const o = order[i] * F.FLOATER_STRIDE
      const look = FLOATER_LOOKS[data[o + F.LOOK]]
      const scale = perspectiveScale(data[o + F.PZ])
      const radius = data[o + F.RADIUS] * scale * frame.pixelRatio
      const cos = Math.cos(data[o + F.TILT]) * radius
      const sin = Math.sin(data[o + F.TILT]) * radius
      const color = `rgb(${channel(data[o + F.RED])},${channel(data[o + F.GREEN])},${channel(data[o + F.BLUE])})`

      // One unit of the transform is the floater's radius, leaning as it leans.
      ctx.setTransform(
        cos,
        sin,
        -sin * data[o + F.ASPECT],
        cos * data[o + F.ASPECT],
        (centerX + (data[o + F.PX] - centerX) * scale) * frame.pixelRatio,
        (centerY + (data[o + F.PY] - centerY) * scale) * frame.pixelRatio,
      )
      ctx.globalAlpha = data[o + F.ALPHA] * (1 - data[o + F.EXIT])
      ctx.fillStyle = ctx.strokeStyle = color
      ctx.lineWidth = 1 / radius
      ctx.beginPath()

      if (look === 'balloon') {
        ctx.moveTo(0, 1.16)
        ctx.lineTo(0, 4.4)
        ctx.stroke()
        ctx.beginPath()
        ctx.ellipse(0, 0, 0.94, 1.16, 0, 0, Math.PI * 2)
        ctx.fill()
      } else if (look === 'bubble') {
        ctx.lineWidth = 0.06
        ctx.arc(0, 0, 0.96, 0, Math.PI * 2)
        ctx.stroke()
      } else if (look === 'lantern') {
        ctx.moveTo(-0.6, 1.05)
        ctx.lineTo(-0.92, -0.35)
        ctx.ellipse(0, -0.35, 0.92, 0.85, 0, Math.PI, Math.PI * 2)
        ctx.lineTo(0.6, 1.05)
        ctx.fill()
      } else {
        this.drawShape(shapes[data[o + F.SHAPE]], color)
      }
    }
  }

  private tile(shape: Shape): HTMLCanvasElement {
    let tile = this.tiles.get(shape.id)
    if (!tile) {
      tile = rasterize(shape, BITMAP_TILE)
      this.tiles.set(shape.id, tile)
    }
    return tile
  }

  /** Fills the shape's mask with `color` on a scratch canvas shared by all pieces. */
  private tinted(shape: Shape, color: string): HTMLCanvasElement {
    if (!this.scratch) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = BITMAP_TILE
      this.scratch = canvas.getContext('2d')
      if (!this.scratch) throw new Error('shuku: 2D canvas is unavailable')
    }
    const { scratch } = this
    scratch.globalCompositeOperation = 'copy'
    scratch.drawImage(this.tile(shape), 0, 0)
    scratch.globalCompositeOperation = 'source-in'
    scratch.fillStyle = color
    scratch.fillRect(0, 0, BITMAP_TILE, BITMAP_TILE)
    return scratch.canvas
  }

  private drawRibbons(frame: Frame): void {
    const { ctx, frames } = this
    const { data, count } = frame.ribbons
    const centerX = frame.width / 2
    const centerY = frame.height / 2
    ctx.setTransform(frame.pixelRatio, 0, 0, frame.pixelRatio, 0, 0)

    // Screen position of one edge of the strip at the given frame.
    const edgeX = (f: number, reach: number): number => {
      const scale = perspectiveScale(frames[f + 2] + frames[f + 8] * reach)
      return centerX + (frames[f] + frames[f + 6] * reach - centerX) * scale
    }
    const edgeY = (f: number, reach: number): number => {
      const scale = perspectiveScale(frames[f + 2] + frames[f + 8] * reach)
      return centerY + (frames[f + 1] + frames[f + 7] * reach - centerY) * scale
    }

    for (let ribbon = 0; ribbon < count; ribbon++) {
      const o = ribbon * R.RIBBON_STRIDE
      const halfWidth = data[o + R.R_HALF_WIDTH]
      R.ribbonFrames(frame.ribbons, ribbon, frames)
      ctx.globalAlpha = data[o + R.R_ALPHA]

      for (let node = 0; node < R.RIBBON_NODES - 1; node++) {
        const f = node * R.FRAME_FLOATS
        const g = f + R.FRAME_FLOATS
        // Face normal of the segment: tangent × side.
        const tx = frames[f + 3]
        const ty = frames[f + 4]
        const tz = frames[f + 5]
        const sx = frames[f + 6]
        const sy = frames[f + 7]
        const sz = frames[f + 8]
        ctx.fillStyle = faceColor(
          data[o + R.R_RED],
          data[o + R.R_GREEN],
          data[o + R.R_BLUE],
          data[o + R.R_MATERIAL],
          ty * sz - tz * sy,
          tz * sx - tx * sz,
          tx * sy - ty * sx,
        )
        ctx.beginPath()
        ctx.moveTo(edgeX(f, -halfWidth), edgeY(f, -halfWidth))
        ctx.lineTo(edgeX(f, halfWidth), edgeY(f, halfWidth))
        ctx.lineTo(edgeX(g, halfWidth), edgeY(g, halfWidth))
        ctx.lineTo(edgeX(g, -halfWidth), edgeY(g, -halfWidth))
        ctx.fill()
      }
    }
  }
}

import { CAMERA_DISTANCE } from '../../core/camera'
import * as F from '../../core/floaters'
import type { FloaterStore } from '../../core/floaters'
import * as P from '../../core/pieces'
import type { PieceStore } from '../../core/pieces'
import * as R from '../../core/ribbons'
import type { RibbonStore } from '../../core/ribbons'
import type { Capacity } from '../../core/scene'
import * as S from '../../core/sparks'
import type { SparkStore } from '../../core/sparks'
import { TILE_SIZE, rasterize } from '../../shapes/atlas'
import { allShapes } from '../../shapes/registry'
import type { Frame, RenderSettings, Renderer } from '../renderer'
import { NIGHT } from '../renderer'
import { FLOATER_FRAGMENT, FLOATER_VERTEX } from './floaterShaders'
import {
  GLINT_FRAGMENT,
  GLINT_VERTEX,
  GRAIN_SIZE,
  PIECE_FRAGMENT,
  PIECE_VERTEX,
  RIBBON_FRAGMENT,
  RIBBON_VERTEX,
} from './shaders'
import { SPARK_FRAGMENT, SPARK_VERTEX } from './sparkShaders'

/** Per-instance attributes of a piece: place 4, quaternion 4, shape 4, colour 4, motion 4. */
const PIECE_LAYOUT = [4, 4, 4, 4, 4]
/** Of a spark: place 4, tail 4, colour 4. */
const SPARK_LAYOUT = [4, 4, 4]
/** Of a floater: place 4, kind 4, colour 4, state 4. */
const FLOATER_LAYOUT = [4, 4, 4, 4]
/** Floats per streamer vertex: position 3, tangent 3, side 3, uv 2, colour 4, info 4. */
const VERTEX_FLOATS = 19
const RIBBON_VERTICES = R.RIBBON_NODES * 2
const RIBBON_INDICES = (R.RIBBON_NODES - 1) * 6
/** Seconds of travel smeared into one frame at `motionBlur: 1`. */
const SHUTTER = 0.011
const MIN_TILE_LAYERS = 16

const sum = (sizes: readonly number[]): number => sizes.reduce((total, size) => total + size, 0)

interface Program {
  readonly handle: WebGLProgram
  readonly uniforms: Readonly<Record<string, WebGLUniformLocation>>
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('shuku: could not create shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    throw new Error(`shuku: shader failed to compile: ${gl.getShaderInfoLog(shader)}`)
  }
  return shader
}

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const handle = gl.createProgram()
  if (!handle) throw new Error('shuku: could not create program')
  const shaders = [compile(gl, gl.VERTEX_SHADER, vertex), compile(gl, gl.FRAGMENT_SHADER, fragment)]
  for (const shader of shaders) gl.attachShader(handle, shader)
  gl.linkProgram(handle)
  for (const shader of shaders) gl.deleteShader(shader)
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`shuku: program failed to link: ${gl.getProgramInfoLog(handle)}`)
  }

  const uniforms: Record<string, WebGLUniformLocation> = {}
  const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(handle, i)
    const location = info && gl.getUniformLocation(handle, info.name)
    if (info && location) uniforms[info.name] = location
  }
  return { handle, uniforms }
}

/** Declares consecutive float attributes of the given sizes, starting at location `first`. */
function layout(
  gl: WebGL2RenderingContext,
  first: number,
  sizes: readonly number[],
  divisor: number,
): void {
  const stride = sum(sizes)
  let offset = 0
  sizes.forEach((size, index) => {
    const location = first + index
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride * 4, offset * 4)
    gl.vertexAttribDivisor(location, divisor)
    offset += size
  })
}

/** One quad per instance: the buffer the instances are written to, and the array that draws them. */
interface Quads {
  readonly array: WebGLVertexArrayObject
  readonly buffer: WebGLBuffer
}

/** GPU resources. They are rebuilt from scratch when a lost context is restored. */
interface Resources {
  pieceProgram: Program
  glintProgram: Program
  ribbonProgram: Program
  sparkProgram: Program
  floaterProgram: Program
  pieces: Quads
  sparks: Quads
  floaters: Quads
  ribbonArray: WebGLVertexArrayObject
  ribbonBuffer: WebGLBuffer
  /** Every buffer, including the static ones that only the vertex arrays refer to. */
  buffers: readonly WebGLBuffer[]
  tiles: WebGLTexture | null
  tileLayers: number
  tilesUploaded: number
}

/**
 * Draws pieces as instanced, lit, textured quads, streamers as a lit triangle
 * strip, and sparks and floaters as quads that face the viewer. Every shape
 * lives in one layer of an array texture; its mip chain doubles as a cheap
 * blur for depth of field.
 */
export class WebGLRenderer implements Renderer {
  /** Returns null when WebGL2 is unavailable, so the caller can fall back. */
  static create(canvas: HTMLCanvasElement, settings: RenderSettings, capacity: Capacity): WebGLRenderer | null {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: true,
      stencil: false,
    })
    return gl ? new WebGLRenderer(canvas, gl, settings, capacity) : null
  }

  private resources: Resources | null = null
  private readonly pieceData: Float32Array
  private sparkData: Float32Array | undefined
  private readonly sparkFloats: number
  private readonly floaterData: Float32Array
  private readonly vertices: Float32Array
  private readonly frames = new Float32Array(R.RIBBON_NODES * R.FRAME_FLOATS)
  private readonly maxRibbons: number
  private readonly onLost = (event: Event): void => {
    // Without preventDefault the browser never restores the context.
    event.preventDefault()
    this.resources = null
  }
  private readonly onRestored = (): void => {
    this.resources = this.build()
  }

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly gl: WebGL2RenderingContext,
    private readonly settings: RenderSettings,
    capacity: Capacity,
  ) {
    this.maxRibbons = capacity.maxRibbons
    this.pieceData = new Float32Array(capacity.maxPieces * sum(PIECE_LAYOUT))
    this.sparkFloats = capacity.maxSparks * sum(SPARK_LAYOUT)
    this.floaterData = new Float32Array(capacity.maxFloaters * sum(FLOATER_LAYOUT))
    this.vertices = new Float32Array(capacity.maxRibbons * RIBBON_VERTICES * VERTEX_FLOATS)
    this.resources = this.build()
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)
  }

  render(frame: Frame): void {
    const { gl, resources, settings } = this
    if (!resources) return

    // The backdrop is the cleared canvas itself: night at the strength of the dusk.
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.depthMask(true)
    gl.clearColor(NIGHT[0] * frame.dusk, NIGHT[1] * frame.dusk, NIGHT[2] * frame.dusk, frame.dusk)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

    const pieces = this.uploadPieces(resources, frame.pieces)
    const ribbons = this.uploadRibbons(resources, frame.ribbons)
    const sparks = this.uploadSparks(resources, frame.sparks)
    const floaters = this.uploadFloaters(resources, frame.floaters)
    if (pieces + ribbons + sparks + floaters === 0) return
    if (pieces + floaters > 0) this.syncTiles(resources)

    // Premultiplied alpha throughout, to match how the browser composites the canvas.
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, resources.tiles)

    // The kinds of thing are not sorted together. Whatever is solid, of every
    // streamer and floater, goes into the depth buffer first, and everything
    // coloured is then tested against it. Soft edges and fading things stay out
    // of the depth buffer, so they never hide what should show through them.
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.colorMask(false, false, false, false)
    this.drawRibbons(resources, frame, ribbons, true)
    this.drawQuads(resources.floaterProgram, resources.floaters, frame, floaters, true)
    gl.colorMask(true, true, true, true)
    gl.depthMask(false)
    this.drawRibbons(resources, frame, ribbons, false)

    // Floaters and pieces each arrive sorted far to near and blend over one another.
    this.drawQuads(resources.floaterProgram, resources.floaters, frame, floaters)
    this.drawQuads(resources.pieceProgram, resources.pieces, frame, pieces)
    this.drawQuads(resources.sparkProgram, resources.sparks, frame, sparks)

    if (settings.glints > 0) {
      gl.disable(gl.DEPTH_TEST)
      this.drawQuads(resources.glintProgram, resources.pieces, frame, pieces)
    }
  }

  dispose(discardCanvas: boolean): void {
    const { gl, resources } = this
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
    this.resources = null

    if (discardCanvas) {
      // Browsers allow only a few live contexts per page, and a discarded
      // canvas keeps its own until it is garbage collected. Give it up now.
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    } else if (resources) {
      // The canvas lives on, and so does its context: a canvas only ever has one.
      const { pieceProgram, glintProgram, ribbonProgram, sparkProgram, floaterProgram } = resources
      for (const program of [pieceProgram, glintProgram, ribbonProgram, sparkProgram, floaterProgram]) {
        gl.deleteProgram(program.handle)
      }
      for (const quads of [resources.pieces, resources.sparks, resources.floaters]) {
        gl.deleteVertexArray(quads.array)
      }
      gl.deleteVertexArray(resources.ribbonArray)
      for (const buffer of resources.buffers) gl.deleteBuffer(buffer)
      gl.deleteTexture(resources.tiles)
    }
  }

  private build(): Resources {
    const { gl } = this
    const create = <T>(resource: T | null): T => {
      if (!resource) throw new Error('shuku: could not allocate a WebGL resource')
      return resource
    }

    const corners = create(gl.createBuffer())
    gl.bindBuffer(gl.ARRAY_BUFFER, corners)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

    /** The corners of one quad at location 0, then room for `floats` of the instance attributes of `sizes`. */
    const quads = (floats: number, sizes: readonly number[]): Quads => {
      const array = create(gl.createVertexArray())
      const buffer = create(gl.createBuffer())
      gl.bindVertexArray(array)
      gl.bindBuffer(gl.ARRAY_BUFFER, corners)
      layout(gl, 0, [2], 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, floats * Float32Array.BYTES_PER_ELEMENT, gl.DYNAMIC_DRAW)
      layout(gl, 1, sizes, 1)
      return { array, buffer }
    }
    const pieces = quads(this.pieceData.length, PIECE_LAYOUT)
    const sparks = quads(this.sparkFloats, SPARK_LAYOUT)
    const floaters = quads(this.floaterData.length, FLOATER_LAYOUT)

    const ribbonBuffer = create(gl.createBuffer())
    const ribbonArray = create(gl.createVertexArray())
    gl.bindVertexArray(ribbonArray)
    gl.bindBuffer(gl.ARRAY_BUFFER, ribbonBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, this.vertices.byteLength, gl.DYNAMIC_DRAW)
    layout(gl, 0, [3, 3, 3, 2, 4, 4], 0)
    const indexBuffer = create(gl.createBuffer())
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.ribbonIndices(), gl.STATIC_DRAW)
    gl.bindVertexArray(null)

    return {
      pieceProgram: link(gl, PIECE_VERTEX, PIECE_FRAGMENT),
      glintProgram: link(gl, GLINT_VERTEX, GLINT_FRAGMENT),
      ribbonProgram: link(gl, RIBBON_VERTEX, RIBBON_FRAGMENT),
      sparkProgram: link(gl, SPARK_VERTEX, SPARK_FRAGMENT),
      floaterProgram: link(gl, FLOATER_VERTEX, FLOATER_FRAGMENT),
      pieces,
      sparks,
      floaters,
      ribbonArray,
      ribbonBuffer,
      buffers: [corners, pieces.buffer, sparks.buffer, floaters.buffer, ribbonBuffer, indexBuffer],
      tiles: null,
      tileLayers: 0,
      tilesUploaded: 0,
    }
  }

  /** Two triangles per segment; the pattern is the same for every streamer. */
  private ribbonIndices(): Uint32Array {
    const indices = new Uint32Array(this.maxRibbons * RIBBON_INDICES)
    let i = 0
    for (let ribbon = 0; ribbon < this.maxRibbons; ribbon++) {
      for (let node = 0; node < R.RIBBON_NODES - 1; node++) {
        const a = ribbon * RIBBON_VERTICES + node * 2
        indices[i++] = a
        indices[i++] = a + 1
        indices[i++] = a + 2
        indices[i++] = a + 2
        indices[i++] = a + 1
        indices[i++] = a + 3
      }
    }
    return indices
  }

  /** Uploads any shapes registered since the last frame, growing the texture if needed. */
  private syncTiles(resources: Resources): void {
    const { gl } = this
    const shapes = allShapes()
    if (shapes.length === resources.tilesUploaded) return

    if (shapes.length > resources.tileLayers) {
      gl.deleteTexture(resources.tiles)
      resources.tileLayers = Math.max(MIN_TILE_LAYERS, 2 ** Math.ceil(Math.log2(shapes.length)))
      resources.tilesUploaded = 0
      resources.tiles = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, resources.tiles)
      const levels = Math.log2(TILE_SIZE) + 1
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, TILE_SIZE, TILE_SIZE, resources.tileLayers)
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    }

    gl.bindTexture(gl.TEXTURE_2D_ARRAY, resources.tiles)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    for (let layer = resources.tilesUploaded; layer < shapes.length; layer++) {
      const tile = rasterize(shapes[layer])
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, TILE_SIZE, TILE_SIZE, 1, gl.RGBA, gl.UNSIGNED_BYTE, tile)
    }
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
    resources.tilesUploaded = shapes.length
  }

  /** Sends the first `floats` of `data` to the buffer of `quads`. */
  private upload(quads: Quads, data: Float32Array, floats: number): void {
    const { gl } = this
    gl.bindBuffer(gl.ARRAY_BUFFER, quads.buffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, floats)
  }

  /** Writes the pieces back to front. Returns how many there are. */
  private uploadPieces(resources: Resources, store: PieceStore): number {
    const { data, count } = store
    if (count === 0) return 0
    const out = this.pieceData
    const order = store.depthOrder()
    let t = 0
    for (let i = 0; i < count; i++) {
      const o = order[i] * P.PIECE_STRIDE
      out[t++] = data[o + P.PX]
      out[t++] = data[o + P.PY]
      out[t++] = data[o + P.PZ]
      out[t++] = data[o + P.SEED]
      out[t++] = data[o + P.QX]
      out[t++] = data[o + P.QY]
      out[t++] = data[o + P.QZ]
      out[t++] = data[o + P.QW]
      out[t++] = data[o + P.HW]
      out[t++] = data[o + P.HH]
      out[t++] = data[o + P.SHAPE]
      out[t++] = data[o + P.MATERIAL]
      out[t++] = data[o + P.RED]
      out[t++] = data[o + P.GREEN]
      out[t++] = data[o + P.BLUE]
      out[t++] = data[o + P.ALPHA]
      out[t++] = data[o + P.VX]
      out[t++] = data[o + P.VY]
      out[t++] = data[o + P.VZ]
      out[t++] = data[o + P.TINT]
    }
    this.upload(resources.pieces, out, t)
    return count
  }

  /** Writes the sparks, each with the stretch of path it is smeared over. Returns how many there are. */
  private uploadSparks(resources: Resources, store: SparkStore): number {
    const { count } = store
    if (count === 0) return 0
    const { data, kinds } = store
    // Like the pool it is filled from, this is only made once there is a spark to draw.
    const out = (this.sparkData ??= new Float32Array(this.sparkFloats))
    let t = 0
    for (let i = 0; i < count; i++) {
      const o = i * S.SPARK_STRIDE
      const { streak, look } = kinds[i]
      out[t++] = data[o + S.PX]
      out[t++] = data[o + S.PY]
      out[t++] = data[o + S.PZ]
      out[t++] = data[o + S.SPAN]
      out[t++] = data[o + S.VX] * streak
      out[t++] = data[o + S.VY] * streak
      out[t++] = data[o + S.VZ] * streak
      out[t++] = data[o + S.GLOW]
      out[t++] = data[o + S.RED]
      out[t++] = data[o + S.GREEN]
      out[t++] = data[o + S.BLUE]
      // The look is the whole part and the seed the fraction, which must stay below 1.
      out[t++] = look + data[o + S.SEED] * 0.999
    }
    this.upload(resources.sparks, out, t)
    return count
  }

  /** Writes the floaters back to front. Returns how many there are. */
  private uploadFloaters(resources: Resources, store: FloaterStore): number {
    const { data, count } = store
    if (count === 0) return 0
    const out = this.floaterData
    const order = store.depthOrder()
    let t = 0
    for (let i = 0; i < count; i++) {
      const o = order[i] * F.FLOATER_STRIDE
      out[t++] = data[o + F.PX]
      out[t++] = data[o + F.PY]
      out[t++] = data[o + F.PZ]
      out[t++] = data[o + F.RADIUS]
      out[t++] = data[o + F.LOOK]
      out[t++] = data[o + F.SHAPE]
      out[t++] = data[o + F.TINT]
      out[t++] = data[o + F.SEED]
      out[t++] = data[o + F.RED]
      out[t++] = data[o + F.GREEN]
      out[t++] = data[o + F.BLUE]
      out[t++] = data[o + F.ALPHA]
      out[t++] = data[o + F.TILT]
      out[t++] = data[o + F.AGE]
      out[t++] = data[o + F.EXIT]
      out[t++] = data[o + F.ASPECT]
    }
    this.upload(resources.floaters, out, t)
    return count
  }

  /** Builds the streamer strips. Returns the number of streamers. */
  private uploadRibbons(resources: Resources, store: RibbonStore): number {
    const { gl, vertices, frames } = this
    const { data, count } = store
    if (count === 0) return 0

    let t = 0
    for (let ribbon = 0; ribbon < count; ribbon++) {
      const o = ribbon * R.RIBBON_STRIDE
      const halfWidth = data[o + R.R_HALF_WIDTH]
      const facetsLong = (data[o + R.R_SEGMENT] * (R.RIBBON_NODES - 1)) / GRAIN_SIZE
      const facetsWide = (halfWidth * 2) / GRAIN_SIZE
      R.ribbonFrames(store, ribbon, frames)

      for (let node = 0; node < R.RIBBON_NODES; node++) {
        const f = node * R.FRAME_FLOATS
        for (let edge = 0; edge < 2; edge++) {
          const reach = edge ? halfWidth : -halfWidth
          vertices[t++] = frames[f] + frames[f + 6] * reach
          vertices[t++] = frames[f + 1] + frames[f + 7] * reach
          vertices[t++] = frames[f + 2] + frames[f + 8] * reach
          vertices[t++] = frames[f + 3]
          vertices[t++] = frames[f + 4]
          vertices[t++] = frames[f + 5]
          vertices[t++] = frames[f + 6]
          vertices[t++] = frames[f + 7]
          vertices[t++] = frames[f + 8]
          vertices[t++] = node / (R.RIBBON_NODES - 1)
          vertices[t++] = edge
          vertices[t++] = data[o + R.R_RED]
          vertices[t++] = data[o + R.R_GREEN]
          vertices[t++] = data[o + R.R_BLUE]
          vertices[t++] = data[o + R.R_ALPHA]
          vertices[t++] = data[o + R.R_MATERIAL]
          vertices[t++] = data[o + R.R_SEED]
          vertices[t++] = facetsLong
          vertices[t++] = facetsWide
        }
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, resources.ribbonBuffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices, 0, t)
    return count
  }

  /** Makes `program` current and sets the uniforms that the programs share. */
  private use(program: Program, frame: Frame, depthOnly: boolean): void {
    const { gl, settings } = this
    const { uniforms } = program
    gl.useProgram(program.handle)
    gl.uniform2f(uniforms.uView, frame.width, frame.height)
    gl.uniform1f(uniforms.uCamera, CAMERA_DISTANCE)
    // Uniforms a program does not declare have no location; setting them is a no-op.
    gl.uniform1f(uniforms.uDof ?? null, settings.depthOfField)
    gl.uniform1f(uniforms.uShutter ?? null, settings.motionBlur * SHUTTER)
    gl.uniform1f(uniforms.uGlint ?? null, settings.glints)
    gl.uniform1f(uniforms.uTime ?? null, frame.time)
    gl.uniform1f(uniforms.uDepthOnly ?? null, depthOnly ? 1 : 0)
    // The tiles are bound to texture unit 0 for the whole frame.
    gl.uniform1i(uniforms.uTiles ?? null, 0)
  }

  private drawQuads(program: Program, quads: Quads, frame: Frame, count: number, depthOnly = false): void {
    if (count === 0) return
    const { gl } = this
    this.use(program, frame, depthOnly)
    gl.bindVertexArray(quads.array)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
  }

  private drawRibbons(resources: Resources, frame: Frame, count: number, depthOnly: boolean): void {
    if (count === 0) return
    const { gl } = this
    this.use(resources.ribbonProgram, frame, depthOnly)
    gl.bindVertexArray(resources.ribbonArray)
    gl.drawElements(gl.TRIANGLES, count * RIBBON_INDICES, gl.UNSIGNED_INT, 0)
  }
}

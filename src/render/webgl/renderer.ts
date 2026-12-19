import { CAMERA_DISTANCE } from '../../core/camera'
import * as P from '../../core/pieces'
import type { PieceStore } from '../../core/pieces'
import * as R from '../../core/ribbons'
import type { RibbonStore } from '../../core/ribbons'
import { TILE_SIZE, rasterize } from '../../shapes/atlas'
import { allShapes } from '../../shapes/registry'
import type { Frame, RenderSettings, Renderer } from '../renderer'
import {
  GLINT_FRAGMENT,
  GLINT_VERTEX,
  GRAIN_SIZE,
  PIECE_FRAGMENT,
  PIECE_VERTEX,
  RIBBON_FRAGMENT,
  RIBBON_VERTEX,
} from './shaders'

/** Floats per piece instance: place 4, quaternion 4, shape 4, colour 4, motion 4. */
const INSTANCE_FLOATS = 20
/** Floats per streamer vertex: position 3, tangent 3, side 3, uv 2, colour 4, info 4. */
const VERTEX_FLOATS = 19
const RIBBON_VERTICES = R.RIBBON_NODES * 2
const RIBBON_INDICES = (R.RIBBON_NODES - 1) * 6
/** Seconds of travel smeared into one frame at `motionBlur: 1`. */
const SHUTTER = 0.011
const MIN_TILE_LAYERS = 16

// Values of the shaders' uPass.
const COLOR_PASS = 0
const SHADOW_PASS = 1
/** Streamers only: writes depth where the strip is solid, and no colour. */
const DEPTH_PASS = 2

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
  stride: number,
  divisor: number,
): void {
  let offset = 0
  sizes.forEach((size, index) => {
    const location = first + index
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride * 4, offset * 4)
    gl.vertexAttribDivisor(location, divisor)
    offset += size
  })
}

/** GPU resources. They are rebuilt from scratch when a lost context is restored. */
interface Resources {
  pieceProgram: Program
  glintProgram: Program
  ribbonProgram: Program
  pieceArray: WebGLVertexArrayObject
  ribbonArray: WebGLVertexArrayObject
  instanceBuffer: WebGLBuffer
  ribbonBuffer: WebGLBuffer
  /** Every buffer, including the static ones that only the vertex arrays refer to. */
  buffers: readonly WebGLBuffer[]
  tiles: WebGLTexture | null
  tileLayers: number
  tilesUploaded: number
}

/**
 * Draws pieces as instanced, lit, textured quads and streamers as a lit
 * triangle strip. Every shape lives in one layer of an array texture; its mip
 * chain doubles as a cheap blur for depth of field and shadows.
 */
export class WebGLRenderer implements Renderer {
  /** Returns null when WebGL2 is unavailable, so the caller can fall back. */
  static create(
    canvas: HTMLCanvasElement,
    settings: RenderSettings,
    maxPieces: number,
    maxRibbons: number,
  ): WebGLRenderer | null {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: true,
      stencil: false,
    })
    return gl ? new WebGLRenderer(canvas, gl, settings, maxPieces, maxRibbons) : null
  }

  private resources: Resources | null = null
  private readonly instances: Float32Array
  private readonly vertices: Float32Array
  private readonly frames = new Float32Array(R.RIBBON_NODES * R.FRAME_FLOATS)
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
    maxPieces: number,
    private readonly maxRibbons: number,
  ) {
    this.instances = new Float32Array(maxPieces * INSTANCE_FLOATS)
    this.vertices = new Float32Array(maxRibbons * RIBBON_VERTICES * VERTEX_FLOATS)
    this.resources = this.build()
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)
  }

  render(frame: Frame): void {
    const { gl, resources, settings } = this
    if (!resources) return

    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.depthMask(true)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

    const pieces = this.uploadPieces(resources, frame.pieces)
    const ribbons = this.uploadRibbons(resources, frame.ribbons)
    if (pieces === 0 && ribbons === 0) return
    this.syncTiles(resources)

    // Premultiplied alpha throughout, to match how the browser composites the canvas.
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

    if (settings.shadows > 0) {
      gl.disable(gl.DEPTH_TEST)
      gl.depthMask(false)
      this.drawRibbons(resources, frame, ribbons, SHADOW_PASS)
      this.drawPieces(resources, frame, pieces, SHADOW_PASS)
    }

    // Streamers and pieces are not sorted together. The solid part of every
    // streamer goes into the depth buffer first, and everything coloured is
    // then tested against it. Soft edges and fading streamers stay out of the
    // depth buffer, so they never hide what should show through them.
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.colorMask(false, false, false, false)
    this.drawRibbons(resources, frame, ribbons, DEPTH_PASS)
    gl.colorMask(true, true, true, true)
    gl.depthMask(false)
    this.drawRibbons(resources, frame, ribbons, COLOR_PASS)

    // Pieces arrive sorted far to near and blend over one another.
    this.drawPieces(resources, frame, pieces, COLOR_PASS)

    if (settings.glints > 0) {
      gl.disable(gl.DEPTH_TEST)
      this.drawGlints(resources, frame, pieces)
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
      for (const program of [resources.pieceProgram, resources.glintProgram, resources.ribbonProgram]) {
        gl.deleteProgram(program.handle)
      }
      gl.deleteVertexArray(resources.pieceArray)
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
    const instanceBuffer = create(gl.createBuffer())
    const pieceArray = create(gl.createVertexArray())
    gl.bindVertexArray(pieceArray)
    gl.bindBuffer(gl.ARRAY_BUFFER, corners)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    layout(gl, 0, [2], 2, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, this.instances.byteLength, gl.DYNAMIC_DRAW)
    layout(gl, 1, [4, 4, 4, 4, 4], INSTANCE_FLOATS, 1)

    const ribbonBuffer = create(gl.createBuffer())
    const ribbonArray = create(gl.createVertexArray())
    gl.bindVertexArray(ribbonArray)
    gl.bindBuffer(gl.ARRAY_BUFFER, ribbonBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, this.vertices.byteLength, gl.DYNAMIC_DRAW)
    layout(gl, 0, [3, 3, 3, 2, 4, 4], VERTEX_FLOATS, 0)
    const indexBuffer = create(gl.createBuffer())
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.ribbonIndices(), gl.STATIC_DRAW)
    gl.bindVertexArray(null)

    return {
      pieceProgram: link(gl, PIECE_VERTEX, PIECE_FRAGMENT),
      glintProgram: link(gl, GLINT_VERTEX, GLINT_FRAGMENT),
      ribbonProgram: link(gl, RIBBON_VERTEX, RIBBON_FRAGMENT),
      pieceArray,
      ribbonArray,
      instanceBuffer,
      ribbonBuffer,
      buffers: [corners, instanceBuffer, ribbonBuffer, indexBuffer],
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

  /** Writes the instance buffer back to front. Returns the number of pieces. */
  private uploadPieces(resources: Resources, store: PieceStore): number {
    const { gl, instances } = this
    const { data, count } = store
    if (count === 0) return 0

    const order = store.depthOrder()
    for (let i = 0; i < count; i++) {
      const o = order[i] * P.PIECE_STRIDE
      const t = i * INSTANCE_FLOATS
      instances[t] = data[o + P.PX]
      instances[t + 1] = data[o + P.PY]
      instances[t + 2] = data[o + P.PZ]
      instances[t + 3] = data[o + P.SEED]
      instances[t + 4] = data[o + P.QX]
      instances[t + 5] = data[o + P.QY]
      instances[t + 6] = data[o + P.QZ]
      instances[t + 7] = data[o + P.QW]
      instances[t + 8] = data[o + P.HW]
      instances[t + 9] = data[o + P.HH]
      instances[t + 10] = data[o + P.SHAPE]
      instances[t + 11] = data[o + P.MATERIAL]
      instances[t + 12] = data[o + P.RED]
      instances[t + 13] = data[o + P.GREEN]
      instances[t + 14] = data[o + P.BLUE]
      instances[t + 15] = data[o + P.ALPHA]
      instances[t + 16] = data[o + P.VX]
      instances[t + 17] = data[o + P.VY]
      instances[t + 18] = data[o + P.VZ]
      instances[t + 19] = data[o + P.TINT]
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, resources.instanceBuffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, instances, 0, count * INSTANCE_FLOATS)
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

  private use(program: Program, frame: Frame): Program['uniforms'] {
    const { gl, settings } = this
    const { uniforms } = program
    gl.useProgram(program.handle)
    gl.uniform2f(uniforms.uView, frame.width, frame.height)
    gl.uniform1f(uniforms.uCamera, CAMERA_DISTANCE)
    // Uniforms a program does not declare have no location; setting them is a no-op.
    gl.uniform1f(uniforms.uDof ?? null, settings.depthOfField)
    gl.uniform1f(uniforms.uShadow ?? null, settings.shadows)
    gl.uniform1f(uniforms.uShutter ?? null, settings.motionBlur * SHUTTER)
    gl.uniform1f(uniforms.uGlint ?? null, settings.glints)
    return uniforms
  }

  private drawPieces(resources: Resources, frame: Frame, count: number, pass: number): void {
    if (count === 0) return
    const { gl } = this
    const uniforms = this.use(resources.pieceProgram, frame)
    gl.uniform1f(uniforms.uPass, pass)
    gl.uniform1i(uniforms.uTiles, 0)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, resources.tiles)
    gl.bindVertexArray(resources.pieceArray)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
  }

  private drawGlints(resources: Resources, frame: Frame, count: number): void {
    if (count === 0) return
    const { gl } = this
    this.use(resources.glintProgram, frame)
    gl.bindVertexArray(resources.pieceArray)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
  }

  private drawRibbons(resources: Resources, frame: Frame, count: number, pass: number): void {
    if (count === 0) return
    const { gl } = this
    const uniforms = this.use(resources.ribbonProgram, frame)
    gl.uniform1f(uniforms.uPass, pass)
    gl.bindVertexArray(resources.ribbonArray)
    gl.drawElements(gl.TRIANGLES, count * RIBBON_INDICES, gl.UNSIGNED_INT, 0)
  }
}

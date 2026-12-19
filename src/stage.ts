import type { Area } from './core/launch'
import type { StageSettings } from './core/options'
import { resolveFloaters, resolveOrigin, resolveSparks, resolveSpawn, resolveStage } from './core/options'
import { createRng } from './core/random'
import { Scene } from './core/scene'
import type { SpawnSpec } from './core/spawn'
import { Canvas2DRenderer } from './render/canvas2d/renderer'
import type { Renderer } from './render/renderer'
import { WebGLRenderer } from './render/webgl/renderer'
import type {
  BurstOptions,
  Choreography,
  Composer,
  EmitOptions,
  Handle,
  Origin,
  OriginArea,
  SpawnOptions,
  StageOptions,
} from './types'

/** Longest step the simulation takes per frame. A slow frame plays in slow motion rather than jumping. */
const MAX_STEP = 1 / 30
/** Step used when the stage is advanced by hand. */
const MANUAL_STEP = 1 / 60
const MAX_PIXEL_RATIO = 2
/** Sparks start in the middle of the stage, and floaters along a line just below it. */
const SPARKS_ORIGIN: OriginArea = { x: 0.5, y: 0.5 }
const FLOATERS_ORIGIN: OriginArea = { x: [0.06, 0.94], y: 1.12 }

const FINISHED: Handle = { stop() {}, done: Promise.resolve() }

const prefersReducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A surface that confetti is launched on: a canvas, the simulation behind it
 * and the frame loop. The canvas is created on first use and released again
 * whenever nothing is in the air, so an idle stage costs nothing.
 */
export class Stage {
  private readonly settings: StageSettings
  private readonly scene: Scene
  private readonly target: HTMLElement | undefined

  private canvas: HTMLCanvasElement | null = null
  private ownsCanvas = false
  private renderer: Renderer | null = null
  private observer: ResizeObserver | null = null
  private width = 0
  private height = 0
  private pixelRatio = 1
  private stale = true
  private request = 0
  private lastTime = 0
  private paused = false
  private destroyed = false

  constructor(options: StageOptions = {}) {
    this.settings = resolveStage(options)
    this.target = options.target
    this.scene = new Scene({ ...this.settings, rng: createRng(this.settings.seed) })
  }

  /** Launches one burst of pieces and streamers. */
  burst(options?: BurstOptions): Handle {
    return this.play((fx) => fx.burst(options))
  }

  /** Launches a steady stream of pieces and streamers. */
  emit(options?: EmitOptions): Handle {
    return this.play((fx) => fx.emit(options))
  }

  /** Runs a choreography as a single effect. */
  play(choreography: Choreography): Handle {
    if (!this.wake()) return FINISHED

    const { scene } = this
    const effect = scene.begin()
    const width = (): number => this.width
    const height = (): number => this.height
    const composer: Composer = {
      burst: (options = {}) =>
        scene.burst(effect, this.spec(options), Math.floor(options.count ?? 140), Math.floor(options.ribbons ?? 0)),
      emit: (options = {}) =>
        scene.emit(effect, this.spec(options), options.rate ?? 60, options.ribbonRate ?? 0, options.duration ?? 3),
      sparks: (options = {}) =>
        scene.spark(
          effect,
          resolveSparks(options),
          this.area(options.origin ?? SPARKS_ORIGIN),
          Math.floor(options.count ?? (options.rate ? 0 : 60)),
          options.rate ?? 0,
          options.duration ?? 3,
        ),
      floaters: (options = {}) =>
        scene.float(
          effect,
          resolveFloaters(options, this.area(options.origin ?? FLOATERS_ORIGIN)),
          Math.floor(options.count ?? (options.rate ? 0 : 12)),
          options.rate ?? 0,
          options.duration ?? 3,
        ),
      dim: (amount) => scene.darken(effect, amount),
      after: (seconds, step) => scene.after(effect, seconds, step),
      random: scene.rng,
      get width() {
        return width()
      },
      get height() {
        return height()
      },
    }
    try {
      choreography(composer)
    } finally {
      scene.seal(effect)
    }
    return { stop: effect.stop, done: effect.done }
  }

  /** Removes everything at once. */
  clear(): void {
    this.scene.clear()
    this.sleep()
  }

  /** Freezes the stage. Effects started meanwhile wait for `resume`. */
  pause(): void {
    this.paused = true
    this.halt()
  }

  resume(): void {
    this.paused = false
    // Stepping by hand may have played everything out already.
    if (this.scene.idle) this.sleep()
    else this.run()
  }

  /**
   * Advances the stage by `seconds` and draws one frame. Meant for a paused
   * stage that already has an effect on it.
   */
  step(seconds: number): void {
    if (!this.renderer) return
    for (let remaining = seconds; remaining > 1e-9; remaining -= MANUAL_STEP) {
      this.scene.step(Math.min(remaining, MANUAL_STEP))
    }
    this.draw()
  }

  /** Removes everything and releases the canvas for good. */
  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.scene.clear()
    this.halt()
    // A canvas that is not the stage's to remove is at least left blank.
    this.draw()
    this.observer?.disconnect()
    this.renderer?.dispose(this.ownsCanvas)
    if (this.ownsCanvas) this.canvas?.remove()
    this.renderer = null
    this.canvas = null
  }

  private spec(options: SpawnOptions): SpawnSpec {
    return resolveSpawn(options, this.area(options.origin))
  }

  /** Where on the stage an origin is, in stage pixels. */
  private area(origin: Origin | undefined): Area {
    const canvas = this.canvas as HTMLCanvasElement
    const { left, top } = canvas.getBoundingClientRect()
    return resolveOrigin(origin, { left, top, width: this.width, height: this.height })
  }

  /** Makes the stage ready to show an effect. Returns false if it must not show one. */
  private wake(): boolean {
    if (this.destroyed || typeof document === 'undefined') return false
    if (this.settings.reducedMotion === 'respect' && prefersReducedMotion()) return false

    const canvas = this.mount()
    if (this.ownsCanvas) canvas.style.display = ''
    this.measure(canvas)
    if (!this.paused) this.run()
    return true
  }

  private mount(): HTMLCanvasElement {
    if (this.canvas) return this.canvas
    const { target } = this

    this.ownsCanvas = !(target instanceof HTMLCanvasElement)
    let canvas = target instanceof HTMLCanvasElement ? target : this.createCanvas()
    try {
      this.renderer = this.createRenderer(canvas)
    } catch (error) {
      if (this.ownsCanvas) canvas.remove()
      if (this.settings.renderer !== 'auto' || !this.ownsCanvas) throw error
      // A canvas that has handed out a WebGL context can never give a 2D one,
      // so the fallback needs a canvas of its own.
      console.warn('shuku: WebGL2 renderer failed, falling back to Canvas 2D.', error)
      canvas = this.createCanvas()
      this.renderer = new Canvas2DRenderer(canvas)
    }

    this.observer = new ResizeObserver(() => (this.stale = true))
    this.observer.observe(canvas)
    this.canvas = canvas
    return canvas
  }

  private createCanvas(): HTMLCanvasElement {
    const { target } = this
    const canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    const style = canvas.style
    style.position = target ? 'absolute' : 'fixed'
    style.inset = '0'
    style.width = '100%'
    style.height = '100%'
    style.pointerEvents = 'none'
    if (target) {
      // The canvas is positioned against its container.
      if (getComputedStyle(target).position === 'static') target.style.position = 'relative'
    } else {
      style.zIndex = String(this.settings.zIndex)
    }
    ;(target ?? document.body).appendChild(canvas)
    return canvas
  }

  private createRenderer(canvas: HTMLCanvasElement): Renderer {
    const { settings } = this
    if (settings.renderer !== 'canvas2d') {
      const webgl = WebGLRenderer.create(canvas, settings, settings)
      if (webgl) return webgl
      if (settings.renderer === 'webgl') throw new Error('shuku: WebGL2 is not available')
    }
    return new Canvas2DRenderer(canvas)
  }

  /** Sizes the backing store to the canvas's CSS box. */
  private measure(canvas: HTMLCanvasElement): void {
    this.stale = false
    this.width = canvas.clientWidth
    this.height = canvas.clientHeight
    this.pixelRatio = this.settings.pixelRatio ?? Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
    this.scene.width = this.width
    this.scene.height = this.height

    const width = Math.max(1, Math.round(this.width * this.pixelRatio))
    const height = Math.max(1, Math.round(this.height * this.pixelRatio))
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height

    // A canvas with no CSS size is laid out at the size of its backing store,
    // so it would grow with every measurement. Hold it at the size it had.
    if (canvas.clientWidth !== this.width || canvas.clientHeight !== this.height) {
      canvas.style.width = `${this.width}px`
      canvas.style.height = `${this.height}px`
    }
  }

  private run(): void {
    if (this.request) return
    this.lastTime = performance.now()
    this.request = requestAnimationFrame(this.tick)
  }

  /** Stops the frame loop, if it is running. */
  private halt(): void {
    if (!this.request) return
    cancelAnimationFrame(this.request)
    this.request = 0
  }

  private readonly tick = (now: number): void => {
    // The next frame is booked before anything else. A choreography may start
    // an effect, pause, clear or destroy the stage from inside the step, or
    // throw: each then finds a loop it can leave running or halt.
    this.request = requestAnimationFrame(this.tick)
    const elapsed = Math.min(Math.max((now - this.lastTime) / 1000, 0), MAX_STEP)
    this.lastTime = now
    this.scene.step(elapsed)
    if (this.scene.idle) this.sleep()
    else this.draw()
  }

  private draw(): void {
    const { canvas, renderer, scene } = this
    if (!canvas || !renderer) return
    if (this.stale) this.measure(canvas)
    renderer.render({
      pieces: scene.pieces,
      ribbons: scene.ribbons,
      sparks: scene.sparks,
      floaters: scene.floaters,
      width: this.width,
      height: this.height,
      pixelRatio: this.pixelRatio,
      time: scene.time,
      dusk: scene.dusk,
    })
  }

  /** Stops the loop and, for a canvas the stage created, gives its memory back. */
  private sleep(): void {
    this.halt()
    this.draw()
    if (this.ownsCanvas && this.canvas) {
      this.canvas.style.display = 'none'
      this.canvas.width = this.canvas.height = 1
    }
  }
}

/** Creates a stage: a full-viewport overlay by default, or one bound to `options.target`. */
export function createStage(options?: StageOptions): Stage {
  return new Stage(options)
}

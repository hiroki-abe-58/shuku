import { perspectiveScale } from './camera'
import type { Range } from './math'
import type { Rng } from './random'
import { between } from './random'

export interface Viewport {
  readonly width: number
  readonly height: number
}

/** A launch volume in stage pixels: `x` and `y` as it appears on screen, `z` its depth. */
export interface Area {
  x: Range
  y: Range
  z: Range
}

/** A launch volume and the cone that things leave it in. */
export interface Launch extends Area {
  /** Radians, measured anticlockwise from the +x axis as seen on screen. */
  angle: number
  spread: number
  velocity: Range
  /** How far the cone opens towards and away from the viewer, `0..1`. */
  depth: number
}

/** The cone never opens further than this towards the viewer, however wide the spread. */
const MAX_DEPTH_SPREAD = 2.2

/** Scratch output of {@link samplePlace} and {@link sampleLaunch}. */
export const launch = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }

/** Picks a start position inside `area` into {@link launch}. */
export function samplePlace(area: Area, rng: Rng, view: Viewport): void {
  const screenX = between(rng, area.x)
  const screenY = between(rng, area.y)
  launch.z = between(rng, area.z)
  // Perspective draws distant things nearer the middle. Undoing it here puts a
  // far layer just as far off the edge of the stage as a near one.
  const outward = 1 / perspectiveScale(launch.z)
  launch.x = view.width / 2 + (screenX - view.width / 2) * outward
  launch.y = view.height / 2 + (screenY - view.height / 2) * outward
}

/** Picks a start position and velocity inside the launch volume and cone into {@link launch}. */
export function sampleLaunch(spec: Launch, rng: Rng, view: Viewport, speedScale: number): void {
  const heading = spec.angle + (rng() - 0.5) * spec.spread
  const lean = (rng() - 0.5) * Math.min(spec.spread, MAX_DEPTH_SPREAD) * spec.depth
  const speed = between(rng, spec.velocity) * speedScale
  const flat = Math.cos(lean) * speed
  samplePlace(spec, rng, view)
  launch.vx = Math.cos(heading) * flat
  launch.vy = -Math.sin(heading) * flat
  launch.vz = Math.sin(lean) * speed
}

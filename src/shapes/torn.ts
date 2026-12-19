import type { Range } from '../core/math'
import { clamp } from '../core/math'
import type { Rng } from '../core/random'
import { between, createRng, pick } from '../core/random'

export type Point = readonly [x: number, y: number]

/** How a family of hand-torn pieces is cut. */
export interface TornStyle {
  /** Number of different pieces to cut. */
  variants: number
  /** Number of tears around a piece. Each piece picks one; repeat an entry to weight it. */
  sides: readonly number[]
  /** Short edge / long edge. */
  aspect: Range
  /** How far a tear wanders off a straight line, as a fraction of its length. */
  rough: number
  /** Widest margin of bare paper that a tear leaves behind, as a fraction of half the short edge. */
  bare: number
}

/** One torn piece. Both outlines are in the unit box (-1..1), which the paper fills. */
export interface TornCut {
  /** The edge of the sheet. */
  paper: readonly Point[]
  /** The edge of its dyed face: the paper's edge, point for point, drawn in where the dye came away. */
  dye: readonly Point[]
  /** Short edge / long edge. */
  aspect: number
}

// Lengths below are in half long edges of a piece.
const TAU = Math.PI * 2
/** Spacing of the points along an outline. */
const STEP = 0.04
/** Length of the longest wave in a tear. */
const WAVE = 0.4
/** How far from the centre a corner lies. */
const REACH: Range = [0.7, 1]
/** How much of a side a corner loses to the tears that meet there. */
const BLUNT: Range = [0.04, 0.16]
/** Stray fibres: every point is nudged by up to this much. */
const FUZZ = 0.006
/** Number of stretches around a piece where the dye came away. */
const LIFTS = 3
/** A bare margin is uneven: its width wavers by this share, about once every so many points. */
const FRAY = 0.2
const FRAY_POINTS = 5
/** The share of a piece's edge along which bare paper shows. */
const BARE_SHARE = 0.55

/**
 * `count` samples of smooth noise along a line, or around a loop: three
 * octaves, the slowest with `knots` waves. Values stay within ±1.75.
 */
function noise(rng: Rng, count: number, knots: number, loop: boolean): number[] {
  const samples = new Array<number>(count).fill(0)
  const span = loop ? count : count - 1
  for (let octave = 0, amplitude = 1; octave < 3; octave++, knots *= 2, amplitude /= 2) {
    const values = Array.from({ length: knots + 1 }, () => rng() * 2 - 1)
    if (loop) values[knots] = values[0]
    for (let i = 0; i < count; i++) {
      const at = (i / span) * knots
      const knot = Math.min(Math.floor(at), knots - 1)
      const t = at - knot
      const eased = t * t * (3 - 2 * t)
      samples[i] += (values[knot] + (values[knot + 1] - values[knot]) * eased) * amplitude
    }
  }
  return samples
}

/** Tears from `a` towards `b`, leaving `b` itself to the tear that starts there. */
function tear(rng: Rng, a: Point, b: Point, rough: number, into: Point[]): void {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const length = Math.hypot(dx, dy)
  const count = Math.max(1, Math.round(length / STEP))
  const drift = noise(rng, count + 1, Math.max(1, Math.round(length / WAVE)), false)
  for (let j = 0; j < count; j++) {
    const t = j / count
    // No drift at either end, so that neighbouring tears meet at the corner.
    const aside = drift[j] * Math.sqrt(Math.sin(Math.PI * t)) * rough
    into.push([
      a[0] + dx * t - dy * aside + (rng() * 2 - 1) * FUZZ,
      a[1] + dy * t + dx * aside + (rng() * 2 - 1) * FUZZ,
    ])
  }
}

/** Where the points lie along one axis. */
function bounds(points: readonly Point[], axis: 0 | 1): [centre: number, half: number] {
  const values = points.map((point) => point[axis])
  const min = Math.min(...values)
  const max = Math.max(...values)
  return [(min + max) / 2, (max - min) / 2]
}

/** Moves and scales both outlines so that the paper fills the unit box, long edge along x. */
function fit(paper: readonly Point[], dye: readonly Point[]): TornCut {
  const [centreX, halfX] = bounds(paper, 0)
  const [centreY, halfY] = bounds(paper, 1)
  const upright = halfY > halfX
  const place = ([x, y]: Point): Point => {
    const fitted: Point = [(x - centreX) / halfX, (y - centreY) / halfY]
    return upright ? [fitted[1], fitted[0]] : fitted
  }
  return {
    paper: paper.map(place),
    dye: dye.map(place),
    aspect: upright ? halfX / halfY : halfY / halfX,
  }
}

function cut(rng: Rng, style: TornStyle): TornCut {
  const sides = pick(rng, style.sides)
  const squash = between(rng, style.aspect)
  const start = rng() * TAU
  const round = Array.from({ length: sides }, (_, k): Point => {
    const angle = start + ((k + (rng() - 0.5) * 0.5) / sides) * TAU
    const reach = between(rng, REACH)
    return [Math.cos(angle) * reach, Math.sin(angle) * reach]
  })
  // Stretch the corners to the proportions asked for, wherever they happened to fall.
  const [centreX, halfX] = bounds(round, 0)
  const [centreY, halfY] = bounds(round, 1)
  const corners = round.map(([x, y]): Point => [(x - centreX) / halfX, ((y - centreY) / halfY) * squash])

  // Tears meet at blunt, uneven corners rather than at points.
  const blunt = corners.flatMap((corner, k) =>
    [corners[(k + sides - 1) % sides], corners[(k + 1) % sides]].map((neighbour): Point => {
      const t = between(rng, BLUNT)
      return [corner[0] + (neighbour[0] - corner[0]) * t, corner[1] + (neighbour[1] - corner[1]) * t]
    }),
  )

  const paper: Point[] = []
  blunt.forEach((from, k) => tear(rng, from, blunt[(k + 1) % blunt.length], style.rough, paper))

  // Tearing pulls the dyed face back from the edge in places, which leaves the
  // core of the sheet showing. The outline runs with its inside on the left.
  const count = paper.length
  const lift = noise(rng, count, LIFTS, true)
  const fray = noise(rng, count, Math.max(LIFTS, Math.round(count / FRAY_POINTS)), true)
  // The margin opens where the noise rises above `floor` and is widest at its peak.
  const ranked = [...lift].sort((a, b) => a - b)
  const floor = ranked[Math.floor(count * (1 - BARE_SHARE))]
  const rise = ranked[count - 1] - floor || 1
  const dye = paper.map(([x, y], i): Point => {
    const [ax, ay] = paper[(i + count - 2) % count]
    const [bx, by] = paper[(i + 2) % count]
    const along = Math.hypot(bx - ax, by - ay) || 1
    const margin = style.bare * squash * clamp((lift[i] - floor) / rise, 0, 1) * (1 + fray[i] * FRAY)
    return [x - ((by - ay) / along) * margin, y + ((bx - ax) / along) * margin]
  })

  return fit(paper, dye)
}

/** Cuts the pieces of a family. The same seed always gives the same pieces. */
export function tornCuts(style: TornStyle, seed: number): TornCut[] {
  const rng = createRng(seed)
  return Array.from({ length: style.variants }, () => cut(rng, style))
}

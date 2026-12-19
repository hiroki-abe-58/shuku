/** Downward acceleration in px/s² at `gravity: 1`. Tuned by eye, not by physics. */
export const GRAVITY = 900

/** Peak gust speed in px/s at `turbulence: 1`. */
const GUST_SPEED = 55

/** Scratch output of {@link sampleAir}: the air velocity at the sampled point. */
export const air = { x: 0, y: 0, z: 0 }

/**
 * Samples the air velocity at a point into {@link air}.
 *
 * Gusts are a few slow travelling waves rather than per-particle noise, so
 * neighbouring pieces are pushed together and the cloud reads as moving air.
 */
export function sampleAir(
  x: number,
  y: number,
  time: number,
  phase: number,
  wind: number,
  turbulence: number,
): void {
  const gust = turbulence * GUST_SPEED
  air.x =
    wind +
    gust *
      (Math.sin(y * 0.0041 + time * 0.83 + phase) * Math.cos(x * 0.0023 - time * 0.57) +
        0.5 * Math.sin(y * 0.0113 - time * 1.71 + x * 0.0047))
  air.y = gust * 0.4 * Math.cos(x * 0.0037 + time * 0.71) * Math.sin(y * 0.0029 + time * 0.43 + phase)
  air.z = gust * 0.6 * Math.sin(x * 0.0031 + y * 0.0027 + time * 0.9 + phase * 3)
}

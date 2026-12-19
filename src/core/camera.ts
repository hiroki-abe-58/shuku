/**
 * The stage is viewed through a fixed perspective camera.
 *
 * World space is CSS pixels: x right, y down, z towards the viewer. The plane
 * z = 0 is in focus and maps 1:1 onto the canvas; the camera sits
 * `CAMERA_DISTANCE` in front of it, looking at the centre of the stage.
 */
export const CAMERA_DISTANCE = 900

/** Depth, as a fraction of the camera distance, where pieces start fading out. */
export const NEAR_FADE = 0.5
/** Depth, as a fraction of the camera distance, where pieces are removed. */
export const NEAR_LIMIT = 0.72
/** Farthest depth the renderers resolve, as a fraction of the camera distance. */
export const FAR_LIMIT = -2

/** How much larger than life something at depth `z` appears. */
export const perspectiveScale = (z: number): number => CAMERA_DISTANCE / (CAMERA_DISTANCE - z)

import { CAMERA, HEADER, float } from './shaders'

/** How far the glow of a spark reaches beyond its core, in core radii. */
const GLOW_REACH = 6

/**
 * One instance per spark: a quad that faces the viewer and, for a moving
 * spark, is drawn out from where the spark is back to where it was.
 */
export const SPARK_VERTEX = /* glsl */ `${HEADER}
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 iPlace; // position, diameter
layout(location = 2) in vec4 iTail;  // the way back along its path, brightness
layout(location = 3) in vec4 iColor; // rgb, look + seed
${CAMERA}
uniform float uDof;

out vec2 vAt;         // px from the tail end of the streak: x along it, y across
flat out vec4 vShape; // streak length and core radius in px, look, seed
flat out vec4 vColor; // rgb, brightness

void main() {
  float look = floor(iColor.a);
  if (iTail.w < 0.004) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  vec4 head = project(iPlace.xyz);
  vec4 tail = project(iPlace.xyz - iTail.xyz);
  vec2 pixels = uView * 0.5;
  vec2 here = head.xy / head.w * pixels;
  // Only a spark streaks. A star or a ring keeps its shape however fast it goes.
  vec2 path = look < 0.5 ? here - tail.xy / tail.w * pixels : vec2(0.0);
  float len = length(path);
  vec2 along = len > 1e-3 ? path / len : vec2(1.0, 0.0);
  vec2 across = vec2(-along.y, along.x);

  // Out of focus, a point of light swells into a dimmer disc.
  float sharp = iPlace.w * 0.5 / head.w;
  float radius = sharp + abs(iPlace.z / uCamera) * uDof * 5.0;
  float reach = look < 0.5 ? radius * ${float(GLOW_REACH)} : radius;

  vec2 corner = here - along * (len * step(aCorner.x, 0.0)) + (along * aCorner.x + across * aCorner.y) * reach;
  gl_Position = vec4(corner / pixels, head.z / head.w, 1.0);
  vAt = vec2(aCorner.x * reach + len * step(0.0, aCorner.x), aCorner.y * reach);
  vShape = vec4(len, radius, look, fract(iColor.a));
  vColor = vec4(iColor.rgb, iTail.w * mix(1.0, sharp / radius, 0.75));
}
`

export const SPARK_FRAGMENT = /* glsl */ `${HEADER}
in vec2 vAt;
flat in vec4 vShape;
flat in vec4 vColor;

out vec4 outColor;

const float REACH = ${float(GLOW_REACH)};
// What a core burns towards at its hottest: white, a little warm.
const vec3 HEAT = vec3(1.0, 0.96, 0.88);

float square(float x) {
  return x * x;
}

void main() {
  float len = vShape.x;
  float radius = vShape.y;
  float look = vShape.z;
  vec3 light;

  if (look < 0.5) {
    // A capsule around the path: distance from it in core radii.
    float along = clamp(vAt.x, 0.0, len);
    float d = length(vec2(vAt.x - along, vAt.y)) / radius;
    float core = exp(-d * d * 1.3);
    float halo = exp(-d * 0.85) * 0.5 * (1.0 - smoothstep(REACH * 0.55, REACH, d));
    // The tail is where the spark was longest ago, and the same light is spread
    // thinner the further it travelled.
    float taper = len > 0.5 ? mix(0.1, 1.0, square(along / len)) : 1.0;
    float thin = mix(1.0, radius * 2.0 / (radius * 2.0 + len), 0.45);
    light = (vColor.rgb * (core + halo) + HEAT * square(core) * 0.6) * taper * thin;
  } else {
    vec2 p = vAt / radius;
    float r2 = dot(p, p);
    float r = sqrt(r2);
    if (look < 1.5) {
      // A four-pointed glint with fainter diagonals, as a lens draws a point of light.
      vec2 diagonal = vec2(p.x + p.y, p.x - p.y) * 0.7071;
      float core = exp(-r2 * 30.0);
      float rays = exp(-abs(p.x * p.y) * 110.0) * exp(-r2 * 3.4) * 0.85;
      float sparks = exp(-abs(diagonal.x * diagonal.y) * 190.0) * exp(-r2 * 10.0) * 0.4;
      float bloom = exp(-r2 * 7.0) * 0.22;
      light = mix(vColor.rgb, HEAT, min(core * 1.4, 0.85)) * (core + rays + sparks + bloom);
    } else {
      // A ring: a thin bright edge inside a soft one.
      light = vColor.rgb * (exp(-square((r - 0.84) / 0.035)) + exp(-square((r - 0.84) / 0.11)) * 0.3);
    }
    light *= 1.0 - smoothstep(0.8, 1.0, r);
  }

  vec3 color = min(light * vColor.a, 1.0);
  // Alpha equal to the brightest channel keeps this valid premultiplied colour:
  // against the dark it adds like light, and on a pale page it still shows.
  float alpha = max(color.r, max(color.g, color.b));
  if (alpha < 0.004) discard;
  outColor = vec4(color, alpha);
}
`

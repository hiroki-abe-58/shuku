import { FAR_LIMIT } from '../../core/camera'
import { TILE_PAD, TILE_SIZE } from '../../shapes/atlas'
import { FILL_LIGHT, KEY_LIGHT } from '../renderer'

/** Edge length, in stage pixels, of one glitter facet. */
export const GRAIN_SIZE = 1.6

const float = (value: number): string => (Number.isInteger(value) ? `${value}.0` : `${value}`)
const vec3 = (v: readonly number[]): string => `vec3(${v.map(float).join(', ')})`

const HEADER = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DArray;
`

/** World space is CSS pixels: x right, y down, z towards the viewer. */
const CAMERA = /* glsl */ `
uniform vec2 uView;
uniform float uCamera;

vec4 project(vec3 p) {
  float w = 1.0 - p.z / uCamera;
  vec2 center = uView * 0.5;
  float depth = p.z / (uCamera * ${float(FAR_LIMIT - 0.5)});
  return vec4((p.x - center.x) / center.x, (center.y - p.y) / center.y, depth * w, w);
}

vec3 viewDirection(vec3 p) {
  return normalize(vec3(uView * 0.5 - p.xy, uCamera - p.z));
}

vec3 rotate(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
`

const LIGHTS = /* glsl */ `
const vec3 KEY = ${vec3(KEY_LIGHT)};
const vec3 FILL = ${vec3(FILL_LIGHT)};
`

/**
 * Shadows are not projected onto a real plane: that would fling them across
 * the page. They are nudged away from the key light and blurred, more so the
 * closer a piece is to the viewer, like the drop shadow of a raised card.
 */
const SHADOW = /* glsl */ `
uniform float uPass;
uniform float uShadow;

// Blur is the mip level a shape is sampled at. Beyond this one a shape would
// bleed past the margin of its tile and show the square it is drawn on.
const float MAX_BLUR = 5.0;

float shadowHeight(float z) {
  return clamp(z + 220.0, 0.0, 700.0);
}

vec4 castShadow(vec4 clip, float height) {
  vec2 offset = normalize(-KEY.xy) * (3.0 + height * 0.028);
  clip.xy += offset / (uView * 0.5) * vec2(1.0, -1.0) * clip.w;
  return clip;
}

float shadowBlur(float height) {
  return 3.8 + height * 0.0018;
}

float shadowStrength(float height) {
  return uShadow * (1.0 - 0.6 * smoothstep(0.0, 700.0, height));
}
`

const LIGHTING = /* glsl */ `
vec2 hash21(float p) {
  vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

vec3 hash32(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yzz) * p3.zyx);
}

vec3 spectrum(float t) {
  return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
}

// The room a mirror-like piece reflects: dim floor, bright ceiling, two softboxes.
float studio(vec3 r) {
  float up = -r.y;
  float ceiling = smoothstep(-0.45, 0.85, up);
  float level = mix(0.44, 1.0, ceiling * ceiling);
  float key = smoothstep(0.8, 0.97, dot(r, KEY));
  float fill = smoothstep(0.88, 0.99, dot(r, FILL));
  // Squared by hand: pow() is undefined for the negative base a downward reflection gives.
  float band = (up + 0.05) * 5.0;
  float horizon = exp(-band * band) * 0.3;
  return level + key * 1.5 + fill * 0.8 + horizon;
}

// n: shading normal, already facing the viewer. t, b: the surface's own axes.
// st: position on the surface, used to sweep colour across it.
// grain: position on the surface counted in glitter facets.
vec3 shade(vec3 base, float material, vec3 n, vec3 t, vec3 b, vec3 v, vec2 st, vec2 grain, float seed, bool back) {
  vec3 h = normalize(KEY + v);
  float ndl = dot(n, KEY);
  float ndh = max(dot(n, h), 0.0);

  if (material < 0.5) {
    // Paper: soft wrap lighting, and a warm glow when lit from behind.
    vec3 c = back ? mix(base, vec3(1.0), 0.14) : base;
    float lit = mix(0.6, 1.06, smoothstep(-0.55, 0.9, ndl));
    float fill = max(dot(n, FILL), 0.0) * 0.1;
    float through = max(-ndl, 0.0) * 0.3;
    return c * (lit + fill) + c * c * through + pow(ndh, 16.0) * 0.08;
  }

  vec3 r = reflect(-v, n);
  float room = studio(r);

  if (material < 1.5) {
    // Foil: a tinted mirror whose reverse is paler, like metallised film.
    vec3 c = back ? mix(base, vec3(0.86, 0.88, 0.92), 0.45) : base;
    return c * room * 1.12 + pow(ndh, 120.0) * 1.8 * mix(vec3(1.0), c, 0.25);
  }

  if (material < 2.5) {
    // Holographic film: silver that splits the light by viewing angle.
    float sweep = dot(r, vec3(0.9, 0.7, 0.4)) * 1.2 + st.x * 0.35 + st.y * 0.2 + seed * 5.0;
    vec3 silver = mix(vec3(0.82, 0.85, 0.9), base, 0.25) * room;
    return silver * 0.62 + spectrum(sweep) * (0.34 + 0.4 * min(room, 1.4)) + pow(ndh, 90.0) * 1.2;
  }

  // Glitter: every cell is a tiny mirror with its own tilt.
  vec3 jitter = hash32(floor(grain) + seed * 50.0) - 0.5;
  vec3 facet = normalize(n + (t * jitter.x + b * jitter.y) * 1.5);
  float sparkle = pow(max(dot(facet, h), 0.0), 48.0) * 2.4
    + pow(max(dot(facet, normalize(FILL + v)), 0.0), 48.0) * 1.2;
  vec3 c = back ? base * 0.92 : base;
  float lit = mix(0.5, 0.95, smoothstep(-0.5, 0.9, ndl));
  return c * (lit + jitter.z * 0.16) + sparkle * mix(vec3(1.0), c, 0.4);
}
`

// One instance per piece. Locations are shared by the piece and glint programs.
const PIECE_ATTRIBUTES = /* glsl */ `
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 iPlace;  // position, seed
layout(location = 2) in vec4 iQuat;
layout(location = 3) in vec4 iShape;  // half extents, tile layer, material
layout(location = 4) in vec4 iColor;  // rgb, alpha
layout(location = 5) in vec4 iMotion; // velocity, tint flag
`

export const PIECE_VERTEX = /* glsl */ `${HEADER}
${PIECE_ATTRIBUTES}
${CAMERA}
${LIGHTS}
${SHADOW}
uniform float uDof;
uniform float uShutter;

out vec2 vUv;
out vec3 vView;
flat out vec3 vNormal;
flat out vec3 vAxisX;
flat out vec3 vAxisY;
flat out vec4 vColor;
flat out vec4 vInfo;   // tile layer, material, seed, tint flag
flat out vec2 vOptics; // blur as a mip level, brightness
flat out vec2 vFacets; // glitter facets per unit of the shape's own coordinates

void main() {
  vec3 center = iPlace.xyz;
  vec3 axisX = rotate(iQuat, vec3(1.0, 0.0, 0.0));
  vec3 axisY = rotate(iQuat, vec3(0.0, 1.0, 0.0));
  vec2 extent = iShape.xy * ${float(TILE_PAD)};
  vec3 arm = axisX * (aCorner.x * extent.x) + axisY * (aCorner.y * extent.y);

  // Motion blur: drag the trailing corners back along the path travelled this frame.
  vec3 smear = iMotion.xyz * uShutter;
  vec3 world = center + arm - smear * step(dot(arm, smear), 0.0);
  float span = 2.0 * max(iShape.x, iShape.y);
  float alpha = iColor.a * span / (span + length(smear.xy));

  // Depth of field: out-of-focus pieces sample blurrier mip levels.
  float depth = center.z / uCamera;
  float blur = min(abs(depth) * uDof * 10.0, MAX_BLUR);
  alpha *= mix(1.0, 0.8, smoothstep(3.0, MAX_BLUR, blur));

  vec4 clip = project(world);
  if (uPass > 0.5) {
    float height = shadowHeight(center.z);
    clip = castShadow(clip, height);
    blur = min(max(blur, shadowBlur(height)), MAX_BLUR);
    alpha *= shadowStrength(height);
  }

  gl_Position = clip;
  vUv = aCorner * 0.5 + 0.5;
  vView = viewDirection(world);
  vNormal = cross(axisX, axisY);
  vAxisX = axisX;
  vAxisY = axisY;
  vColor = vec4(iColor.rgb, alpha);
  vInfo = vec4(iShape.zw, iPlace.w, iMotion.w);
  // Distant pieces lose a little brightness, as if seen through haze.
  vOptics = vec2(blur, mix(1.0, 0.8, clamp(-depth, 0.0, 1.0)));
  vFacets = iShape.xy / ${float(GRAIN_SIZE)};
}
`

export const PIECE_FRAGMENT = /* glsl */ `${HEADER}
uniform sampler2DArray uTiles;
uniform float uPass;

in vec2 vUv;
in vec3 vView;
flat in vec3 vNormal;
flat in vec3 vAxisX;
flat in vec3 vAxisY;
flat in vec4 vColor;
flat in vec4 vInfo;
flat in vec2 vOptics;
flat in vec2 vFacets;

out vec4 outColor;
${LIGHTS}
${LIGHTING}
void main() {
  // The mip level that suits the piece's size on screen, or a blurrier one if asked for.
  vec2 texel = vUv * ${float(TILE_SIZE)};
  float sharp = 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel))));
  vec4 tile = textureLod(uTiles, vec3(vUv, vInfo.x), max(sharp, vOptics.x));
  float alpha = tile.a * vColor.a;
  if (alpha < 0.003) discard;
  if (uPass > 0.5) {
    outColor = vec4(0.0, 0.0, 0.0, alpha);
    return;
  }

  // Tinted shapes are a mask filled with the piece colour; others keep their own.
  vec3 base = mix(tile.rgb / max(tile.a, 1e-4), vColor.rgb, vInfo.w);
  vec3 view = normalize(vView);
  bool back = dot(vNormal, view) < 0.0;

  // No piece of paper is perfectly flat. A slight curl makes highlights sweep across it.
  vec2 st = (vUv - 0.5) * ${float(TILE_PAD * 2)};
  vec2 curl = (hash21(vInfo.z * 91.7) - 0.5) * 1.2;
  vec3 normal = normalize(vNormal + vAxisX * (st.x * curl.x) + vAxisY * (st.y * curl.y));
  if (back) normal = -normal;

  vec3 color = shade(base, vInfo.y, normal, vAxisX, vAxisY, view, st, st * vFacets, vInfo.z, back);
  outColor = vec4(clamp(color * vOptics.y, 0.0, 1.0) * alpha, alpha);
}
`

/** A lens flare over every shiny piece that is, right now, mirroring the key light. */
export const GLINT_VERTEX = /* glsl */ `${HEADER}
${PIECE_ATTRIBUTES}
${CAMERA}
${LIGHTS}
uniform float uGlint;

out vec2 vPoint;
flat out vec4 vFlare; // rgb, intensity

void main() {
  float material = iShape.w;
  vec3 center = iPlace.xyz;
  vec3 view = viewDirection(center);
  vec3 normal = rotate(iQuat, vec3(0.0, 0.0, 1.0));
  normal *= sign(dot(normal, view));

  float mirror = pow(max(dot(normal, normalize(KEY + view)), 0.0), 40.0);
  float shine = material < 0.5 ? 0.0 : (material < 2.5 ? 1.0 : 0.7);
  float intensity = smoothstep(0.45, 1.0, mirror) * shine * iColor.a * iMotion.w * uGlint;
  if (intensity < 0.01) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  // Small flakes flare too: the flare has a size of its own on top of the piece's.
  float glare = min(intensity, 1.0);
  float radius = max(iShape.x, iShape.y) * (1.6 + 3.2 * glare) + 7.0 * glare;
  gl_Position = project(center + vec3(aCorner * radius, 0.0));
  vPoint = aCorner;
  vFlare = vec4(mix(vec3(1.0), iColor.rgb, 0.35), intensity);
}
`

export const GLINT_FRAGMENT = /* glsl */ `${HEADER}
in vec2 vPoint;
flat in vec4 vFlare;

out vec4 outColor;

void main() {
  float r2 = dot(vPoint, vPoint);
  vec2 diagonal = vec2(vPoint.x + vPoint.y, vPoint.x - vPoint.y) * 0.7071;
  float core = exp(-r2 * 14.0) * 0.9;
  float rays = exp(-abs(vPoint.x * vPoint.y) * 60.0) * exp(-r2 * 3.0) * 0.75;
  float sparks = exp(-abs(diagonal.x * diagonal.y) * 90.0) * exp(-r2 * 7.0) * 0.5;
  float fade = 1.0 - smoothstep(0.7, 1.0, sqrt(r2));

  vec3 color = min(vFlare.rgb * (core + rays + sparks) * fade * vFlare.a, 1.0);
  // Alpha equal to the brightest channel keeps this valid premultiplied colour,
  // yet lets it add to whatever lies beneath.
  outColor = vec4(color, max(color.r, max(color.g, color.b)));
}
`

export const RIBBON_VERTEX = /* glsl */ `${HEADER}
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aTangent;
layout(location = 2) in vec3 aSide;
layout(location = 3) in vec2 aUv;    // along, across: both 0..1
layout(location = 4) in vec4 aColor; // rgb, alpha
layout(location = 5) in vec4 aInfo;  // material, seed, length and width in glitter facets
${CAMERA}
${LIGHTS}
${SHADOW}
uniform float uDof;

out vec2 vUv;
out vec3 vView;
out vec3 vTangent;
out vec3 vSide;
flat out vec4 vColor;
flat out vec4 vInfo;
flat out float vSoft; // extra edge softness, as a fraction of the width

void main() {
  float depth = aPosition.z / uCamera;
  float soft = abs(depth) * uDof * 0.7;
  float alpha = aColor.a;

  vec4 clip = project(aPosition);
  if (uPass > 0.5 && uPass < 1.5) {
    // Shadow pass.
    float height = shadowHeight(aPosition.z);
    clip = castShadow(clip, height);
    soft += 0.3 + height * 0.0006;
    alpha *= shadowStrength(height);
  }

  gl_Position = clip;
  vUv = aUv;
  vView = viewDirection(aPosition);
  vTangent = aTangent;
  vSide = aSide;
  vColor = vec4(aColor.rgb * mix(1.0, 0.8, clamp(-depth, 0.0, 1.0)), alpha);
  vInfo = aInfo;
  vSoft = soft;
}
`

export const RIBBON_FRAGMENT = /* glsl */ `${HEADER}
uniform float uPass;

in vec2 vUv;
in vec3 vView;
in vec3 vTangent;
in vec3 vSide;
flat in vec4 vColor;
flat in vec4 vInfo;
flat in float vSoft;

out vec4 outColor;
${LIGHTS}
${LIGHTING}
void main() {
  // The strip has hard geometric edges; soften them here instead of paying for MSAA.
  float across = vUv.y;
  float edge = fwidth(across) * 1.2 + vSoft;
  float tip = fwidth(vUv.x) * 1.5;
  float alpha = vColor.a
    * smoothstep(0.0, edge, across) * smoothstep(0.0, edge, 1.0 - across)
    * smoothstep(0.0, tip, vUv.x) * smoothstep(0.0, tip, 1.0 - vUv.x);
  if (alpha < 0.003) discard;
  if (uPass > 1.5) {
    // Depth pass: only the solid part of the strip may hide what lies behind it.
    if (alpha < 0.5) discard;
    outColor = vec4(0.0);
    return;
  }
  if (uPass > 0.5) {
    // Shadow pass.
    outColor = vec4(0.0, 0.0, 0.0, alpha);
    return;
  }

  vec3 tangent = normalize(vTangent);
  vec3 side = normalize(vSide);
  vec3 view = normalize(vView);
  vec3 flatNormal = cross(tangent, side);
  bool back = dot(flatNormal, view) < 0.0;

  // Curling ribbon is cupped across its width.
  vec2 st = vec2(vUv.x * 6.0, across * 2.0 - 1.0);
  vec3 normal = normalize(flatNormal + side * (st.y * 0.7));
  if (back) normal = -normal;

  vec2 grain = vUv * vInfo.zw;
  vec3 color = shade(vColor.rgb, vInfo.x, normal, tangent, side, view, st, grain, vInfo.y, back);
  outColor = vec4(clamp(color, 0.0, 1.0) * alpha, alpha);
}
`

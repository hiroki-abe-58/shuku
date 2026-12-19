import { TILE_PAD, TILE_SIZE } from '../../shapes/atlas'
import { CAMERA, HEADER, LIGHTS, PAPER_CORE, SPECTRUM, float } from './shaders'

/** Seconds a floating shape takes to pop up to its full size. */
const POP_IN = 0.35

/**
 * One instance per floater: a quad that faces the viewer and leans with the
 * floater. What is drawn on it depends on the look.
 */
export const FLOATER_VERTEX = /* glsl */ `${HEADER}
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 iPlace; // position, radius
layout(location = 2) in vec4 iKind;  // look, tile layer, tint flag, seed
layout(location = 3) in vec4 iColor; // rgb, alpha
layout(location = 4) in vec4 iState; // tilt, age, exit, aspect
${CAMERA}
uniform float uDof;

out vec2 vAt;        // position in radii from the centre, y down
flat out vec4 vKind;
flat out vec4 vColor;
flat out vec4 vState;
flat out float vSoft; // how far out of focus, in radii

void main() {
  float look = iKind.x;
  float radius = iPlace.w;

  // The part of the look that the quad has to cover, in radii.
  vec2 extent = vec2(1.6);
  vec2 middle = vec2(0.0);
  if (look < 0.5) {
    // A balloon trails its string.
    extent = vec2(1.7, 3.0);
    middle = vec2(0.0, 1.75);
  } else if (look > 1.5 && look < 2.5) {
    // A lantern lights the air around it.
    extent = vec2(2.4);
  } else if (look > 2.5) {
    extent = vec2(${float(TILE_PAD)}, ${float(TILE_PAD)} * iState.w);
    // A shape pops up a little past its size and settles back.
    float t = clamp(iState.y / ${float(POP_IN)}, 0.0, 1.0) - 1.0;
    radius *= 1.0 + 2.70158 * t * t * t + 1.70158 * t * t;
  }

  vec2 at = middle + aCorner * extent;
  float c = cos(iState.x);
  float s = sin(iState.x);
  vec3 world = iPlace.xyz + vec3(at.x * c - at.y * s, at.x * s + at.y * c, 0.0) * radius;

  gl_Position = project(world);
  vAt = at;
  vKind = iKind;
  vColor = iColor;
  vState = iState;
  vSoft = abs(iPlace.z / uCamera) * uDof * 5.0 * gl_Position.w / max(radius, 1.0);
}
`

export const FLOATER_FRAGMENT = /* glsl */ `${HEADER}
uniform sampler2DArray uTiles;
uniform float uTime;
// Above 0.5 a floater writes depth where it is solid, and no colour.
uniform float uDepthOnly;

in vec2 vAt;
flat in vec4 vKind;
flat in vec4 vColor;
flat in vec4 vState;
flat in float vSoft;

out vec4 outColor;
${LIGHTS}
${PAPER_CORE}
${SPECTRUM}
const vec3 VIEW = vec3(0.0, 0.0, 1.0);

float square(float x) {
  return x * x;
}

// Each look returns premultiplied colour. p is the position in radii, y down;
// px is the size of a pixel there and soft the blur, in the same unit.

vec4 balloon(vec2 p, vec3 base, float seed, float tilt, float px, float soft) {
  // The body is an egg, narrower towards the knot.
  float taper = 1.0 - 0.17 * smoothstep(-0.2, 1.15, p.y);
  vec2 e = vec2(p.x / taper, p.y / 1.16);
  float d = length(e);
  float body = 1.0 - smoothstep(1.0 - px * 1.5 - soft, 1.0, d);

  vec3 n = normalize(vec3(e, sqrt(max(1.0 - d * d, 0.0)) + 0.06));
  float ndl = dot(n, KEY);
  float ndh = max(dot(n, normalize(KEY + VIEW)), 0.0);
  float rim = 1.0 - n.z;
  vec3 color = base * mix(0.56, 1.06, smoothstep(-0.7, 0.9, ndl));
  // Latex seen edge-on is denser and deeper in colour.
  color = mix(color, base * base, rim * rim * 0.6);
  // Light bounces up into it from below, and the key light shows as a window.
  color += base * 0.16 * smoothstep(0.1, 0.9, n.y) * (1.0 - rim);
  color += pow(ndh, 70.0) * 0.85 + pow(ndh, 9.0) * 0.13;

  // The knot flares out below the body.
  float flare = 0.05 + (p.y - 1.13) * 0.42;
  float knot = (1.0 - smoothstep(flare - px, flare + px, abs(p.x)))
    * smoothstep(1.1, 1.14, p.y) * (1.0 - smoothstep(1.34, 1.38 + px, p.y));

  // The string hangs from the knot. It stays near upright when the balloon
  // leans, and a slow wave runs down it.
  float down = p.y - 1.36;
  float hang = -tan(tilt) * down * 0.9 + sin(down * 2.3 - uTime * 2.1 + seed * 40.0) * 0.045 * down;
  float width = max(0.014, px * 0.75);
  float cord = (1.0 - smoothstep(width, width + px * 1.5 + soft, abs(p.x - hang)))
    * step(0.0, down) * (1.0 - smoothstep(2.9, 3.3, down)) * 0.85;

  vec4 result = vec4(vec3(0.74, 0.74, 0.77) * cord, cord);
  result = mix(result, vec4(base * 0.72, 1.0), knot);
  return mix(result, vec4(min(color, 1.0), 1.0), body);
}

vec4 bubble(vec2 p, vec3 tint, float seed, float exit, float px, float soft) {
  float angle = atan(p.y, p.x);
  float r = length(p);
  // The film is never still: the outline wobbles.
  float wobble = 1.0
    + 0.03 * sin(angle * 2.0 + uTime * 3.1 + seed * 40.0)
    + 0.018 * sin(angle * 3.0 - uTime * 4.3 + seed * 17.0);
  float d = r / wobble;
  float inside = 1.0 - smoothstep(1.0 - px * 1.5 - soft, 1.0, d);

  // Seen edge-on the film is thick with colour; face-on it is almost not there.
  float edge = pow(1.0 - sqrt(max(1.0 - d * d, 0.0)), 1.5);
  float swirl = edge * 1.5 + 0.2 * sin(angle * 2.0 + uTime * 0.6 + seed * 30.0) + p.y * 0.22 + seed * 3.0;
  vec3 film = mix(mix(spectrum(swirl), tint, 0.3), vec3(1.0), 0.22);
  float cover = (0.05 + 0.62 * edge) * inside;

  // The room it mirrors: a bright arc of window up left, a fainter one opposite.
  vec2 outward = r > 1e-4 ? p / r : vec2(0.0);
  float arc = smoothstep(0.52, 0.72, d) * (1.0 - smoothstep(0.8, 0.94, d));
  float shine = arc * smoothstep(0.7, 0.98, dot(outward, normalize(vec2(-0.62, -0.78)))) * 0.85
    + arc * smoothstep(0.86, 0.99, dot(outward, normalize(vec2(0.6, 0.8)))) * 0.4
    + exp(-dot(p - vec2(-0.3, -0.37), p - vec2(-0.3, -0.37)) * 70.0) * 0.9;
  shine *= inside;

  // When it pops, the film is gone at once and a ring of droplets flies out.
  float whole = 1.0 - smoothstep(0.0, 0.3, exit);
  float cell = fract(angle / 6.28318 * 13.0 + seed * 9.0) - 0.5;
  float drops = exp(-square(r - 1.0 - exit * 0.45) * 260.0 - cell * cell * 40.0)
    * step(0.001, exit) * (1.0 - exit) * 0.8;

  vec3 color = (film * cover + shine) * whole + mix(vec3(1.0), film, 0.4) * drops;
  return vec4(color, max((cover + shine * 0.9) * whole, drops));
}

vec4 lantern(vec2 p, vec3 paper, float seed, float px, float soft) {
  float flicker = 0.9 + 0.1 * sin(uTime * 9.0 + seed * 50.0) * sin(uTime * 5.3 + seed * 19.0);
  // A dome on top, tapering down to the open mouth.
  float mouth = 1.05;
  float width = p.y < -0.35
    ? 0.92 * sqrt(max(1.0 - square((p.y + 0.35) / 0.85), 0.0))
    : mix(0.92, 0.6, smoothstep(-0.35, mouth, p.y));
  float d = abs(p.x) / max(width, 1e-3);
  float feather = (px * 1.5 + soft) / max(width, 0.2);
  float body = (1.0 - smoothstep(1.0 - feather, 1.0, d))
    * (1.0 - smoothstep(mouth - px * 1.5 - soft, mouth, p.y)) * step(-1.2, p.y);

  // The flame sits in the mouth and lights the paper from inside.
  vec2 from = p - vec2(0.0, 0.8);
  float heat = exp(-dot(from, from) * 0.85);
  float bulge = sqrt(max(1.0 - d * d, 0.0));
  float ribs = 1.0 - 0.07 * pow(abs(sin(d * 4.7)), 10.0);
  vec3 lit = paper * (0.42 + 0.92 * heat) * (0.7 + 0.3 * bulge) * ribs + vec3(1.0, 0.86, 0.55) * heat * heat * 0.55;

  // It lights the air around it too.
  vec2 off = p - vec2(0.0, 0.2);
  float halo = exp(-dot(off, off) * 0.75) * 0.3 * (1.0 - smoothstep(1.7, 2.4, length(p)));
  vec3 glow = mix(paper, vec3(1.0, 0.8, 0.45), 0.5) * halo * (1.0 - body);

  vec3 color = (min(lit, 1.0) * body + glow) * flicker;
  return vec4(color, max(body, max(glow.r, max(glow.g, glow.b))));
}

vec4 shape(vec2 p, vec3 base, float layer, float tint, float aspect, float soft) {
  vec2 uv = vec2(p.x, p.y / aspect) / ${float(TILE_PAD * 2)} + 0.5;
  vec2 texel = uv * ${float(TILE_SIZE)};
  float sharp = 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel))));
  vec4 tile = textureLod(uTiles, vec3(uv, layer), max(sharp, min(soft * 20.0, 5.0)));
  // As on a piece: white takes the colour, black is bare paper. Untinted shapes keep their own.
  vec3 own = tile.rgb / max(tile.a, 1e-4);
  vec3 color = mix(own, mix(CORE, base, own.r), tint);
  // A soft light from the upper left, so that it is not quite flat.
  color *= 0.92 + 0.16 * smoothstep(0.7, -0.7, p.y + p.x * 0.5);
  return vec4(min(color, 1.0) * tile.a, tile.a);
}

void main() {
  float look = vKind.x;
  float px = length(fwidth(vAt)) * 0.7071;
  bool isBubble = look > 0.5 && look < 1.5;

  vec4 color;
  if (look < 0.5) color = balloon(vAt, vColor.rgb, vKind.w, vState.x, px, vSoft);
  else if (isBubble) color = bubble(vAt, vColor.rgb, vKind.w, vState.z, px, vSoft);
  else if (look < 2.5) color = lantern(vAt, vColor.rgb, vKind.w, px, vSoft);
  else color = shape(vAt, vColor.rgb, vKind.y, vKind.z, vState.w, vSoft);

  // A bubble pops, and draws that itself. Everything else fades away.
  color *= vColor.a * (isBubble ? 1.0 : 1.0 - vState.z);
  if (color.a < 0.003) discard;
  if (uDepthOnly > 0.5) {
    // Only what is solid may hide what lies behind it, and a bubble never is.
    if (isBubble || color.a < 0.5) discard;
    outColor = vec4(0.0);
    return;
  }
  outColor = min(color, 1.0);
}
`

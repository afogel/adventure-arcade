/**
 * The shaders of the walkthrough view (engine/walk.ts). Four small programs:
 *
 *  - ROOM draws one stop: its picture pulled out into the room's real shape by its depth
 *    picture, seen from wherever the camera is now, and lit by the lamps in the room;
 *  - BLEND lays the stop being left over the stop being walked to;
 *  - GLOW and FINISH are the air and the lens: light that blooms and hangs, shafts from a
 *    window, dust, the roll-off towards white, the dark corners and the grain.
 *
 * Colours are worked on as light (squared going in, square-rooted coming out), as in shade.ts.
 */

/** How many lamps a room can be lit by at once (the stop's own, and the next stop's mid-step). */
export const MAX_LAMPS = 8;
/** How many patches of a picture can sway at once. */
export const MAX_SWAYS = 4;

const HEAD = `#version 300 es
precision highp float;
`;

/** The stop's picture as a sheet of points, each pushed out to its real distance. */
export const ROOM_VERTEX = `${HEAD}
layout(location = 0) in vec2 corner;
uniform sampler2D depthMap;
uniform mat4 toWorld;
uniform mat4 toView;
uniform mat4 toScreen;
uniform vec4 lens;
uniform float ring;
uniform vec2 panini;
out vec2 uv;
out vec3 world;
out float away;

vec3 placeOf(vec2 p) {
  float z = 1.0 / mix(lens.w, lens.z, textureLod(depthMap, p, 0.0).r);
  if (ring > 0.5) {
    // the picture goes the whole way round: across it is an angle, not a place on a flat wall
    float angle = (p.x - 0.25) * 6.2831853;
    return vec3(sin(angle) * z, (1.0 - p.y * 2.0) * lens.y * z, -cos(angle) * z);
  }
  return vec3((p.x * 2.0 - 1.0) * lens.x * z, (1.0 - p.y * 2.0) * lens.y * z, -z);
}

void main() {
  vec4 point = toWorld * vec4(placeOf(corner), 1.0);
  vec4 seen = toView * point;
  uv = corner;
  world = point.xyz;
  away = -seen.z;
  vec4 clip = toScreen * seen;
  if (panini.x > 0.0) {
    float r = length(seen.xz);
    clip.w = (panini.x * r - seen.z) / (1.0 + panini.x);
    clip.y -= panini.y * clip.w;
  }
  gl_Position = clip;
}`;

export const ROOM_FRAGMENT = `${HEAD}
in vec2 uv;
in vec3 world;
in float away;
uniform sampler2D picture;
uniform sampler2D depthMap;
uniform mat4 toWorld;
uniform vec4 lens;
uniform float ring;
uniform vec2 step;
uniform vec3 ambient;
uniform vec4 lampAt[${String(MAX_LAMPS)}];
uniform vec4 lampGlow[${String(MAX_LAMPS)}];
uniform vec4 haze;
// what moves in a breath of air: where in the picture (xy), how far round (z), how much (w)
uniform vec4 sway[${String(MAX_SWAYS)}];
uniform float time;
out vec4 colour;

float distOf(vec2 p) {
  return 1.0 / mix(lens.w, lens.z, textureLod(depthMap, p, 0.0).r);
}

vec3 placeOf(vec2 p) {
  float z = distOf(p);
  if (ring > 0.5) {
    // the picture goes the whole way round: across it is an angle, not a place on a flat wall
    float angle = (p.x - 0.25) * 6.2831853;
    return vec3(sin(angle) * z, (1.0 - p.y * 2.0) * lens.y * z, -cos(angle) * z);
  }
  return vec3((p.x * 2.0 - 1.0) * lens.x * z, (1.0 - p.y * 2.0) * lens.y * z, -z);
}

void main() {
  // leaves and flowers rustle subtly in a breath of air without warping nearby wood
  vec2 drift = vec2(0.0);
  float texAspect = ring > 0.5 ? (3.14159265 / max(lens.y, 0.001)) : (lens.x / max(lens.y, 0.001));
  for (int i = 0; i < ${String(MAX_SWAYS)}; i++) {
    if (sway[i].z <= 0.0 || sway[i].w <= 0.0) continue;
    vec2 delta = uv - sway[i].xy;
    if (ring > 0.5) delta.x = fract(delta.x + 0.5) - 0.5;
    float d = length(vec2(delta.x, delta.y / texAspect));
    float near = 1.0 - smoothstep(0.25, 1.0, d / sway[i].z);
    float beat = time * 1.15 + float(i) * 1.7;
    drift += near * sway[i].w * vec2(
      (sin(beat + uv.y * 22.0) * 0.0014 + sin(beat * 1.9 + uv.x * 36.0) * 0.0007) / texAspect,
      sin(beat * 0.8 + uv.x * 20.0) * 0.0006);
  }
  vec3 paint = texture(picture, uv + drift).rgb;
  paint *= paint;

  // which way the surface here faces, from how the room's depth changes around it
  vec3 across = placeOf(uv + vec2(step.x, 0.0)) - placeOf(uv - vec2(step.x, 0.0));
  vec3 down = placeOf(uv + vec2(0.0, step.y)) - placeOf(uv - vec2(0.0, step.y));
  vec3 facing = normalize(mat3(toWorld) * cross(across, -down));

  // where a near thing ends and the far wall begins, the sheet is stretched thin between them:
  // it is marked as a guess, so the other stop's picture wins there when there is one
  float here = distOf(uv);
  float jump = max(
    abs(distOf(uv + vec2(step.x, 0.0)) - distOf(uv - vec2(step.x, 0.0))),
    abs(distOf(uv + vec2(0.0, step.y)) - distOf(uv - vec2(0.0, step.y)))
  ) / here;
  float sure = 1.0 - 0.7 * smoothstep(0.12, 0.3, jump);

  vec3 light = ambient;
  for (int i = 0; i < ${String(MAX_LAMPS)}; i++) {
    vec3 to = lampAt[i].xyz - world;
    float far = length(to);
    float fall = 1.0 - smoothstep(0.0, lampAt[i].w, far);
    // light wraps a little round corners, as it does in a small room with pale walls
    float catching = 0.4 + 0.6 * max(dot(facing, to / max(far, 0.001)), 0.0);
    light += lampGlow[i].rgb * (fall * fall * catching * lampGlow[i].a);
  }
  vec3 lit = paint * light;
  // far things sink into the air of the house
  lit = mix(haze.rgb, lit, exp(-away * haze.a));
  colour = vec4(sqrt(max(lit, 0.0)), sure);
}`;

/** One triangle strip over the whole screen. */
export const FULL_VERTEX = `${HEAD}
layout(location = 0) in vec2 corner;
out vec2 uv;
void main() {
  uv = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

export const BLEND_FRAGMENT = `${HEAD}
in vec2 uv;
uniform sampler2D leaving;
uniform sampler2D arriving;
uniform float along;
// 0: the two change over evenly. 1: the next opens out from 'door'. 2: it wipes in from 'side'.
uniform float kind;
uniform vec2 door;
uniform float side;
uniform float shape;
uniform vec3 empty;
out vec4 colour;
void main() {
  vec4 a = texture(leaving, uv);
  vec4 b = texture(arriving, uv);
  float t = along;
  if (kind > 1.5) {
    float x = side > 0.0 ? uv.x : 1.0 - uv.x;
    float edge = 1.0 - along * 1.3;
    t = smoothstep(edge, edge + 0.3, x);
  } else if (kind > 0.5) {
    // the next room opens out from 'door' and reaches every corner by the end
    vec2 reach = max(door, 1.0 - door);
    float farthest = max(length(reach * vec2(shape, 1.0)), 0.001);
    float d = length((uv - door) * vec2(shape, 1.0)) / farthest;
    float lead = 0.38;
    t = smoothstep(0.0, 1.0, along * (1.0 + lead) - d * lead);
  }
  float wa = a.a * (1.0 - t);
  float wb = b.a * t;
  float both = wa + wb;
  // where neither stop has anything to show (past the edge of both pictures), the dark of the house
  vec3 seen = both > 0.0 ? (a.rgb * wa + b.rgb * wb) / both : empty;
  float known = clamp(max(a.a, b.a) * 4.0, 0.0, 1.0);
  colour = vec4(mix(empty, seen, known), 1.0);
}`;

export const FINISH_FRAGMENT = `${HEAD}
in vec2 uv;
uniform sampler2D scene;
uniform vec2 grid;
uniform float smoothScene;
uniform float shape;
uniform float time;
uniform float dark;
uniform float bloom;
uniform float dust;
uniform float dusk;
uniform vec3 sun;
out vec4 colour;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec3 lightOf(vec2 at, float blur) {
  vec3 c = textureLod(scene, at, blur).rgb;
  return c * c;
}

// motes of dust: a few to a cell, each drifting and turning in and out of the light
float motes(vec2 at, float size, float speed) {
  vec2 g = at * size + vec2(time * 0.011 * speed, time * 0.017 * speed);
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float seed = hash(id);
  if (seed < 0.55) return 0.0;
  vec2 off = vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5;
  off += 0.12 * vec2(sin(time * 0.4 + seed * 40.0), cos(time * 0.33 + seed * 23.0));
  float glint = 0.5 + 0.5 * sin(time * (0.5 + seed) + seed * 60.0);
  return smoothstep(0.07, 0.0, length(f - off * 0.6)) * glint;
}

void main() {
  // the picture keeps its pixels; the air over it is smooth, at the screen's own sharpness
  vec2 sampleUv = smoothScene > 0.5 ? uv : (floor(uv * grid) + 0.5) / grid;
  vec3 lit = lightOf(sampleUv, 0.0);
  vec3 soft = lightOf(uv, 2.0);
  vec3 wide = lightOf(uv, 3.8);
  vec3 halo = max(soft - 0.58, 0.0) * 0.45 + max(wide - 0.42, 0.0) * 0.35;

  // light from a window or a lamp reaches out through the air towards the eye
  vec3 rays = vec3(0.0);
  if (sun.z > 0.0) {
    vec2 hop = (sun.xy - uv) / 16.0;
    vec2 p = uv + hop * hash(gl_FragCoord.xy);
    float weight = 1.0;
    for (int i = 0; i < 16; i++) {
      rays += max(lightOf(p, 2.6) - 0.55, 0.0) * weight;
      p += hop;
      weight *= 0.9;
    }
    rays *= sun.z * 0.16;
  }

  vec2 air = vec2(uv.x * shape, uv.y);
  float specks = motes(air, 9.0, 1.0) + motes(air + 4.3, 17.0, -0.7) * 0.6;
  float twilight = clamp(dusk, 0.0, 1.0);
  float basePeak = min(max(lit.r, max(lit.g, lit.b)), 1.0);
  vec3 duskBase = lit * vec3(0.74, 0.79, 0.96) + vec3(0.010, 0.014, 0.038) * (1.0 - basePeak);
  lit = mix(lit, duskBase, twilight);
  lit += halo * (bloom + twilight * 0.25) + rays * (1.0 - twilight * 0.55) + specks * dust * (wide * 1.6 + rays * 4.0 + 0.012);

  // roll off towards white instead of clipping, keeping the hue
  float peak = max(lit.r, max(lit.g, lit.b));
  if (peak > 0.6) {
    float rolled = 0.6 + (1.0 - exp(-(peak - 0.6) * 1.8)) * 0.4;
    lit = lit * (rolled / peak) + vec3(max(0.0, peak - 1.2) * 0.06);
  }
  // darker towards the corners, as through an old lens
  vec2 off = uv - 0.5;
  lit *= 1.0 - dot(off, off) * 0.7;

  lit = sqrt(max(lit, 0.0));
  lit = mix(lit, vec3(0.016, 0.012, 0.02), dark);
  lit += (hash(gl_FragCoord.xy + fract(time)) - 0.5) / 255.0;
  colour = vec4(clamp(lit, 0.0, 1.0), 1.0);
}`;

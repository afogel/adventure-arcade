/**
 * A lighting pass for games that are about light. A game draws its picture and its lights on
 * two ordinary 2D canvases, as before; this takes both and shades the picture on the GPU:
 *
 *  - surfaces take the light that falls on them (a lawn near a pink lamp turns pink and bright,
 *    and falls away into shade further off), which 2D canvas blending can't do;
 *  - light blooms and hangs in the air as a wide soft haze;
 *  - bright areas roll off towards white instead of clipping, so colours stay rich;
 *  - overlapping colours are added as real light is (in linear terms), so they blend cleanly;
 *  - the light is smooth and full-colour at the screen's own sharpness, over pixel art that
 *    keeps its pixels: the look of 32-bit era 2D;
 *  - the whole field of light drifts, folds and breathes slowly, so nothing sits still.
 *
 * `lightPass` returns null where WebGL isn't there; the game then keeps its own 2D picture.
 */

export interface LightOptions {
  /** Seconds since the game began: drives the slow drift and breath of the light. */
  time?: number;
  /** How bright the lights are as a whole, 0..1 or so. Default 1. */
  swell?: number;
  /** 0 = clear, 1 = faded to the dark colour: for fades between scenes. Default 0. */
  dark?: number;
  /** How strongly surfaces take the light that falls on them. Default 1. */
  surface?: number;
  /** How much light hangs in the air around its source. Default 1. */
  bloom?: number;
  /**
   * A touch for the light to ripple out from, like a drop in water: where (0..1 across and
   * down the picture) and how many seconds ago.
   */
  ripple?: { x: number; y: number; age: number } | null;
}

export interface LightPass {
  /**
   * Shades `picture` with `lights` and shows the result. Both are canvases the game has drawn:
   * the picture as it would look with no light of its own, and the lights as soft colour on
   * clear (any size; it's stretched over the picture). `behind`, if given, is the picture as it
   * was before the things in front of the lights were drawn (same size as the picture): those
   * things then stand in front of the glow instead of being washed out by it.
   */
  render: (
    picture: HTMLCanvasElement,
    lights: HTMLCanvasElement,
    options?: LightOptions,
    behind?: HTMLCanvasElement,
  ) => void;
}

const VERTEX = `
attribute vec2 corner;
varying vec2 uv;
void main() {
  uv = corner * 0.5 + 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

const FRAGMENT = `
precision highp float;
varying vec2 uv;
uniform sampler2D picture;
uniform sampler2D lights;
uniform sampler2D behind;
uniform float layered;
uniform vec2 grid;
uniform float time;
uniform float swell;
uniform float dark;
uniform float surface;
uniform float bloom;
uniform vec3 ripple;

// Light is added up in linear terms (the lights canvas holds roughly gamma-2 values), so two
// colours that overlap blend the way real light does and don't go to mud or to flat white.
vec3 lightAt(vec2 at) {
  vec4 c = texture2D(lights, at);
  return c.rgb * c.rgb * c.a;
}

// the light around a point: a ring of samples at a radius (in picture pixels)
vec3 ring(vec2 at, float radius, float turn) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float a = (float(i) + turn) * 0.7853982;
    sum += lightAt(at + vec2(cos(a), sin(a)) * radius / grid);
  }
  return sum / 8.0;
}

// many lights piled on one spot ease towards full instead of burning out, keeping their colour
vec3 eased(vec3 l) {
  return l / (1.0 + max(l.r, max(l.g, l.b)) * 0.9);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 at = vec2(uv.x, 1.0 - uv.y);
  // the picture keeps its pixels; the light is worked out smoothly, at the screen's own sharpness
  vec3 base = texture2D(picture, (floor(at * grid) + 0.5) / grid).rgb;
  base *= base;
  // the same spot before the things in front of the lights were drawn
  vec3 back = texture2D(behind, (floor(at * grid) + 0.5) / grid).rgb;
  back *= back;
  vec3 gap = abs(base - back);
  // 0 where nothing stands in front, 1 where something solid does; in between for things you
  // can see through (rain, a soft shadow), which then only tint the lit ground behind them
  float front = layered * smoothstep(0.0, 0.1, gap.r + gap.g + gap.b);

  // the air is never still: the whole field of light drifts and folds very slowly
  vec2 flow = vec2(
    sin(at.y * 9.0 + time * 0.31) + sin(at.x * 5.0 - time * 0.23 + at.y * 3.0),
    cos(at.x * 8.0 + time * 0.27) + sin(at.y * 6.0 + time * 0.19 - at.x * 2.0)
  );
  vec2 lit = at + flow * 0.0045;
  // a touch sends one soft ring out through the light, bending it as it passes
  if (ripple.z >= 0.0) {
    vec2 away = (at - ripple.xy) * vec2(1.0, grid.y / grid.x);
    float r = length(away);
    float crest = r - ripple.z * 0.3;
    float wave = sin(crest * 60.0) * exp(-crest * crest * 220.0) * exp(-ripple.z * 2.2);
    lit += (away / max(r, 0.001)) * wave * 0.012 * smoothstep(0.0, 0.03, r);
  }
  // and it breathes: slow swells of brightness that pass through it, never all at once
  float breath = swell * (0.86 + 0.14 * sin(time * 0.55 + at.x * 4.0 + at.y * 3.0 + flow.x));

  vec3 near = lightAt(lit) * breath;
  vec3 around = ring(lit, 9.0, 0.0) * breath;
  vec3 far = (ring(lit, 26.0, 0.5) * 0.55 + ring(lit, 54.0, 0.0) * 0.45) * breath;

  // what falls on the surface here: mostly the nearby light, a little from far off
  vec3 falling = eased(near * 0.4 + around * 0.7 + far * 0.6);
  // the far edge of a light fades out with no line to it
  float reach = max(falling.r, max(falling.g, falling.b));
  falling *= reach / (reach + 0.03);
  // and the light itself, hanging in the wet air
  vec3 air = eased(near * 0.6 + around * 0.3 + far * 0.3) * bloom;

  // the ground and whatever else is behind the lights: it sinks a little away from any light,
  // takes the colour of what falls on it, and the lit air hangs over it
  vec3 ground = back * (0.72 + 0.28 * smoothstep(0.0, 0.08, reach));
  ground += (back + 0.01) * falling * 7.0 * surface + air;
  // things in front keep their own colours: the light is behind them, they catch a little on
  // their skin and only a breath of the haze drifts across
  vec3 solid = base * (1.0 + falling * 1.5 * surface) + air * 0.14;
  vec3 colour = mix(ground + (base - back), solid, front);
  colour = max(colour, 0.0);

  // roll off towards white instead of clipping, keeping the hue
  float peak = max(colour.r, max(colour.g, colour.b));
  if (peak > 0.6) {
    float rolled = 0.6 + (1.0 - exp(-(peak - 0.6) * 1.8)) * 0.4;
    colour = colour * (rolled / peak) + vec3(max(0.0, peak - 1.2) * 0.06);
  }

  // darker towards the corners
  vec2 off = at - 0.5;
  colour *= 1.0 - dot(off, off) * 0.45;

  colour = sqrt(max(colour, 0.0));
  colour = mix(colour, vec3(0.02, 0.016, 0.047), dark);
  // a breath of grain, so the smooth gradients never show steps
  colour += (hash(gl_FragCoord.xy + fract(time)) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(colour, 0.0, 1.0), 1.0);
}`;

function compile(gl: WebGLRenderingContext, kind: number, source: string): WebGLShader | null {
  const shader = gl.createShader(kind);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS) !== true) return null;
  return shader;
}

function textureOf(gl: WebGLRenderingContext, smooth: boolean): WebGLTexture | null {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  const filter = smooth ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

/** Sets the pass up on `canvas` (which must not have a 2D context). Null if WebGL isn't there. */
export function lightPass(canvas: HTMLCanvasElement): LightPass | null {
  const open = (): WebGLRenderingContext | null => {
    try {
      return canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
    } catch {
      return null;
    }
  };
  const gl = open();
  if (!gl) return null;
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) return null;
  gl.useProgram(program);

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const pictureTexture = textureOf(gl, false);
  const lightsTexture = textureOf(gl, true);
  const behindTexture = textureOf(gl, false);
  gl.uniform1i(gl.getUniformLocation(program, 'behind'), 2);
  const layered = gl.getUniformLocation(program, 'layered');
  gl.uniform1i(gl.getUniformLocation(program, 'picture'), 0);
  gl.uniform1i(gl.getUniformLocation(program, 'lights'), 1);
  const grid = gl.getUniformLocation(program, 'grid');
  const time = gl.getUniformLocation(program, 'time');
  const swell = gl.getUniformLocation(program, 'swell');
  const dark = gl.getUniformLocation(program, 'dark');
  const surface = gl.getUniformLocation(program, 'surface');
  const bloom = gl.getUniformLocation(program, 'bloom');
  const ripple = gl.getUniformLocation(program, 'ripple');
  const context = gl;
  let lost = false;
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    lost = true;
  });

  return {
    render: (picture, lights, options = {}, behind) => {
      if (lost) return;
      context.viewport(0, 0, canvas.width, canvas.height);
      context.activeTexture(context.TEXTURE0);
      context.bindTexture(context.TEXTURE_2D, pictureTexture);
      context.texImage2D(
        context.TEXTURE_2D,
        0,
        context.RGBA,
        context.RGBA,
        context.UNSIGNED_BYTE,
        picture,
      );
      context.activeTexture(context.TEXTURE1);
      context.bindTexture(context.TEXTURE_2D, lightsTexture);
      context.texImage2D(
        context.TEXTURE_2D,
        0,
        context.RGBA,
        context.RGBA,
        context.UNSIGNED_BYTE,
        lights,
      );
      context.activeTexture(context.TEXTURE2);
      context.bindTexture(context.TEXTURE_2D, behindTexture);
      context.texImage2D(
        context.TEXTURE_2D,
        0,
        context.RGBA,
        context.RGBA,
        context.UNSIGNED_BYTE,
        behind ?? picture,
      );
      context.uniform1f(layered, behind ? 1 : 0);
      context.uniform2f(grid, picture.width, picture.height);
      context.uniform1f(time, (options.time ?? 0) % 3600);
      context.uniform1f(swell, options.swell ?? 1);
      context.uniform1f(dark, options.dark ?? 0);
      context.uniform1f(surface, options.surface ?? 1);
      context.uniform1f(bloom, options.bloom ?? 1);
      const drop = options.ripple;
      context.uniform3f(ripple, drop?.x ?? 0, drop?.y ?? 0, drop ? drop.age : -1);
      context.drawArrays(context.TRIANGLE_STRIP, 0, 4);
    },
  };
}

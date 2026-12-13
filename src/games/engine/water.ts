/**
 * A pass that brings a still picture a little to life, for cutscenes (see cutscene.ts). It sits
 * beside the lighting pass in shade.ts and works the same way: the picture goes to the GPU once
 * and a small program redraws it every frame.
 *
 *  - water ripples: where the mask is white, each row of the picture slides a pixel or two from
 *    side to side, the rows out of step with each other, so reflections shimmer as they do on a
 *    pond; now and then a glint of light catches a crest;
 *  - the light is never quite still: a slow, faint swell of brightness passes over the whole
 *    picture, like thin cloud crossing the sun;
 *  - a few leaves drift down across it.
 *
 * `waterPass` returns null where WebGL isn't there; the cutscene then keeps its still picture.
 */

export interface WaterPass {
  /**
   * The picture to show, and where its water is: a mask the same shape as the picture, white
   * on water and black elsewhere (any size; it's stretched over the picture), or null for none.
   */
  load: (picture: HTMLImageElement, mask: HTMLImageElement | null) => void;
  /** Draws the picture as it looks `time` seconds in, with `leaves` leaves in the air. */
  render: (time: number, leaves: number) => void;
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
uniform sampler2D mask;
uniform vec2 grid;
uniform float time;
uniform float leaves;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 at = vec2(uv.x, 1.0 - uv.y);
  vec2 pixel = 1.0 / grid;
  float water = texture2D(mask, at).r;

  // each row of the water slides from side to side, the rows out of step: two waves of
  // different lengths, so the pattern never quite repeats
  float row = at.y * grid.y;
  float slide = sin(row * 0.52 + time * 1.7) * 0.6 + sin(row * 0.19 - time * 1.1 + at.x * 7.0) * 0.4;
  float lift = sin(at.x * grid.x * 0.05 + time * 0.8 + row * 0.1);
  vec2 from = at + vec2(slide * 2.4 * pixel.x, lift * 0.7 * pixel.y) * water;
  // never pull the bank into the water: a sample from dry land stays where it was
  from = mix(at, from, step(0.5, texture2D(mask, from).r));
  vec3 colour = texture2D(picture, from).rgb;

  // a glint now and then on a crest: short bright dashes that come and go
  vec2 dash = floor(vec2(at.x * grid.x / 5.0, row / 2.0));
  float spark = step(0.992, hash(dash + floor(time * 2.5) * 17.0)) * step(0.3, slide);
  colour += vec3(0.32, 0.34, 0.3) * spark * step(0.9, water);

  // thin cloud crossing the sun: a slow, faint swell of brightness over everything
  colour *= 0.965 + 0.05 * sin(time * 0.33 + at.x * 3.0 + at.y * 1.7)
    + 0.02 * sin(time * 0.21 - at.x * 5.0);

  // leaves drifting down: each a few pixels of autumn colour, swaying as it falls
  for (int i = 0; i < 12; i++) {
    if (float(i) >= leaves) break;
    float n = float(i);
    float seed = hash(vec2(n, 3.7));
    float fall = fract(seed + time * (0.028 + 0.02 * hash(vec2(n, 9.1))));
    vec2 leaf = vec2(
      fract(hash(vec2(n, 1.3)) + time * 0.006 + sin(time * 0.9 + n * 2.1) * 0.012),
      fall * 1.1 - 0.05
    );
    vec2 off = (at - leaf) * grid;
    float turn = sin(time * 2.0 + n);
    if (abs(off.x) < 3.5 + turn * 1.5 && abs(off.y) < 2.5 - turn) {
      vec3 tint = mix(vec3(0.85, 0.42, 0.12), vec3(0.78, 0.6, 0.16), hash(vec2(n, 5.5)));
      colour = mix(colour, tint, 0.9);
    }
  }

  gl_FragColor = vec4(clamp(colour, 0.0, 1.0), 1.0);
}`;

function compile(gl: WebGLRenderingContext, kind: number, source: string): WebGLShader | null {
  const shader = gl.createShader(kind);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS) !== true) {
    gl.deleteShader(shader);
    return null;
  }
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

/** Everything the pass keeps on the GPU. All of it is gone when the browser drops the context. */
interface Rig {
  pictureTexture: WebGLTexture | null;
  maskTexture: WebGLTexture | null;
  grid: WebGLUniformLocation | null;
  time: WebGLUniformLocation | null;
  leaves: WebGLUniformLocation | null;
}

function rigOf(gl: WebGLRenderingContext): Rig | null {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  if (!vertex || !fragment) {
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    return null;
  }
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const pictureTexture = textureOf(gl, false);
  const maskTexture = textureOf(gl, true);
  gl.uniform1i(gl.getUniformLocation(program, 'picture'), 0);
  gl.uniform1i(gl.getUniformLocation(program, 'mask'), 1);
  return {
    pictureTexture,
    maskTexture,
    grid: gl.getUniformLocation(program, 'grid'),
    time: gl.getUniformLocation(program, 'time'),
    leaves: gl.getUniformLocation(program, 'leaves'),
  };
}

/**
 * Sets the pass up on `canvas` (which must not have a 2D context). Null if WebGL isn't there.
 * `load` sizes the canvas to the picture. As in shade.ts, nothing is drawn while the browser
 * has taken the GPU away, and the picture is sent again when it comes back.
 */
export function waterPass(canvas: HTMLCanvasElement): WaterPass | null {
  const open = (): WebGLRenderingContext | null => {
    try {
      return canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
    } catch {
      return null;
    }
  };
  const context = open();
  if (!context) return null;
  let rig = rigOf(context);
  if (!rig) return null;
  let shown: { picture: HTMLImageElement; mask: HTMLImageElement | null } | null = null;

  const send = (): void => {
    if (!rig || !shown || context.isContextLost()) return;
    context.activeTexture(context.TEXTURE0);
    context.bindTexture(context.TEXTURE_2D, rig.pictureTexture);
    context.texImage2D(
      context.TEXTURE_2D,
      0,
      context.RGBA,
      context.RGBA,
      context.UNSIGNED_BYTE,
      shown.picture,
    );
    context.activeTexture(context.TEXTURE1);
    context.bindTexture(context.TEXTURE_2D, rig.maskTexture);
    if (shown.mask)
      context.texImage2D(
        context.TEXTURE_2D,
        0,
        context.RGBA,
        context.RGBA,
        context.UNSIGNED_BYTE,
        shown.mask,
      );
    else
      context.texImage2D(
        context.TEXTURE_2D,
        0,
        context.RGBA,
        1,
        1,
        0,
        context.RGBA,
        context.UNSIGNED_BYTE,
        new Uint8Array([0, 0, 0, 255]),
      );
    context.uniform2f(rig.grid, shown.picture.naturalWidth, shown.picture.naturalHeight);
  };

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    rig = null;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    rig = rigOf(context);
    send();
  });

  return {
    load: (picture, mask) => {
      shown = { picture, mask };
      canvas.width = picture.naturalWidth;
      canvas.height = picture.naturalHeight;
      send();
    },
    render: (time, leaves) => {
      if (!rig || !shown || context.isContextLost()) return;
      context.viewport(0, 0, canvas.width, canvas.height);
      context.uniform1f(rig.time, time % 3600);
      context.uniform1f(rig.leaves, leaves);
      context.drawArrays(context.TRIANGLE_STRIP, 0, 4);
    },
  };
}

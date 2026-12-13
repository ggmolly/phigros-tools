import { chart as tracks } from "../coo";
import { type Chart, type Effect, ticksOf } from "./chart";
import { BACKGROUND } from "./render";

// Phira's presets (prpr/src/core/shaders, GPL-3.0, adapted there from godotshaders.com and shadertoy.com), their
// defaults in their uniforms' comments as Phira reads them. circleBlur's loops are bounded as WebGL asks
const PRESETS: Record<string, string> = {
  chromatic: `#version 100
precision mediump float;

varying lowp vec2 uv;
uniform sampler2D screenTexture;

uniform float sampleCount; // %3% int 1..64
uniform float power; // %0.01%

void main() {
  vec3 sum = vec3(0.0);
  vec3 c = vec3(0.0);
  vec2 offset = (uv - vec2(0.5)) * vec2(1, -1);
  int sample_count = int(sampleCount);
  for (int i = 0; i < 64; ++i) {
    if (i >= sample_count) break;
    float t = 2.0 * float(i) / float(sample_count - 1); // range 0.0->2.0
    vec3 slice = vec3(1.0 - t, 1.0 - abs(t - 1.0), t - 1.0);
    slice = max(slice, 0.0);
    sum += slice;
    vec2 slice_offset = (t - 1.0) * power * offset;
    c += slice * texture2D(screenTexture, uv + slice_offset).rgb;
  }
  gl_FragColor.rgb = c / sum;
}`,
  circleBlur: `#version 100
precision mediump float;

varying lowp vec2 uv;
uniform vec2 screenSize;
uniform sampler2D screenTexture;

uniform float size; // %10.0%

void main() {
  vec4 c = texture2D(screenTexture, uv);
  float brightest = dot(c, c);
  vec2 pixel_size = 1.0 / screenSize;
  float r = min(size, 64.0);
  for (float i = 0.0; i < 128.0; i++) {
    float x = i - r;
    if (x >= r) break;
    for (float j = 0.0; j < 128.0; j++) {
      float y = j - r;
      if (y >= r) break;
      if (x * x + y * y > r * r) continue;
      vec4 new_c = texture2D(screenTexture, uv + pixel_size * vec2(x, y));
      float new_length = dot(new_c, new_c);
      if (new_length > brightest) {
        brightest = new_length;
        c = new_c;
      }
    }
  }
  gl_FragColor = c;
}`,
  fisheye: `#version 100
precision mediump float;

varying lowp vec2 uv;
uniform vec2 screenSize;
uniform sampler2D screenTexture;

uniform float power; // %-0.1%

void main() {
  vec2 p = vec2(uv.x, uv.y * screenSize.y / screenSize.x);
  float aspect = screenSize.x / screenSize.y;
  vec2 m = vec2(0.5, 0.5 / aspect);
  vec2 d = p - m;
  float r = sqrt(dot(d, d));

  float new_power = (2.0 * 3.141592 / (2.0 * sqrt(dot(m, m)))) * power;

  float bind = new_power > 0.0? sqrt(dot(m, m)): (aspect < 1.0? m.x: m.y);

  vec2 nuv;
  if (new_power > 0.0)
    nuv = m + normalize(d) * tan(r * new_power) * bind / tan(bind * new_power);
  else
    nuv = m + normalize(d) * atan(r * -new_power * 10.0) * bind / atan(-new_power * bind * 10.0);

  gl_FragColor = texture2D(screenTexture, vec2(nuv.x, nuv.y * aspect));
}`,
  glitch: `#version 100
precision highp float;

varying lowp vec2 uv;
uniform sampler2D screenTexture;
uniform float time;

uniform float power; // %0.03%
uniform float rate; // %0.6% 0..1
uniform float speed; // %5.0%
uniform float blockCount; // %30.5%
uniform float colorRate; // %0.01% 0..1

float my_trunc(float x) {
  return x < 0.0? -floor(-x): floor(x);
}

float random(float seed) {
  return fract(543.2543 * sin(dot(vec2(seed, seed), vec2(3525.46, -54.3415))));
}

void main() {
  float enable_shift = float(random(my_trunc(time * speed)) < rate);

  vec2 fixed_uv = uv;
  fixed_uv.x += (random((my_trunc(uv.y * blockCount) / blockCount) + time) - 0.5) * power * enable_shift;

  vec4 pixel_color = texture2D(screenTexture, fixed_uv);
  pixel_color.r = mix(
    pixel_color.r,
    texture2D(screenTexture, fixed_uv + vec2(colorRate, 0.0)).r,
    enable_shift
  );
  pixel_color.b = mix(
    pixel_color.b,
    texture2D(screenTexture, fixed_uv + vec2(-colorRate, 0.0)).b,
    enable_shift
  );
  gl_FragColor = pixel_color;
}`,
  grayscale: `#version 100
precision mediump float;

varying lowp vec2 uv;
uniform sampler2D screenTexture;

uniform float factor; // %1.0% 0..1

void main() {
  vec3 color = texture2D(screenTexture, uv).xyz;
  vec3 lum = vec3(0.299, 0.587, 0.114);
  vec3 gray = vec3(dot(lum, color));
  gl_FragColor = vec4(mix(color, gray, factor), 1.0);
}`,
  noise: `#version 100
precision highp float;

varying lowp vec2 uv;
uniform sampler2D screenTexture;

uniform float seed; // %81.0%
uniform float power; // %0.03% 0..1

vec2 random(vec2 pos) {
  return fract(sin(vec2(dot(pos, vec2(12.9898,78.233)), dot(pos, vec2(-148.998,-65.233)))) * 43758.5453);
}

void main() {
  vec2 new_uv = uv + (random(uv + vec2(seed, 0.0)) - vec2(0.5, 0.5)) * power;
  gl_FragColor = texture2D(screenTexture, new_uv);
}`,
  pixel: `#version 100
precision mediump float;

varying lowp vec2 uv;
uniform vec2 screenSize;
uniform sampler2D screenTexture;

uniform float size; // %10.0%

void main() {
  vec2 factor = screenSize / size;
  float x = floor(uv.x * factor.x + 0.5) / factor.x;
  float y = floor(uv.y * factor.y + 0.5) / factor.y;
  gl_FragColor = texture2D(screenTexture, vec2(x, y));
}`,
  radialBlur: `#version 100
precision mediump float;

varying lowp vec2 uv;
uniform sampler2D screenTexture;

uniform float centerX; // %0.5% 0..1
uniform float centerY; // %0.5% 0..1
uniform float power; // %0.01% 0..1
uniform float sampleCount; // %6% int 1..64

void main() {
  vec2 direction = uv - vec2(centerX, centerY);
  vec3 c = vec3(0.0);
  float f = 1.0 / sampleCount;
  for (float i = 0.0; i < 64.0; ++i) {
    if (i >= sampleCount) break;
    c += texture2D(screenTexture, uv - power * direction * i).rgb * f;
  }
  gl_FragColor.rgb = c;
}`,
  shockwave: `#version 100
precision mediump float;

varying lowp vec2 uv;
uniform vec2 screenSize;
uniform sampler2D screenTexture;

uniform float progress; // %0.2% 0..1
uniform float centerX; // %0.5% 0..1
uniform float centerY; // %0.5% 0..1
uniform float width; // %0.1%
uniform float distortion; // %0.8%
uniform float expand; // %10.0%

void main() {
  float aspect = screenSize.y / screenSize.x;

  vec2 center = vec2(centerX, centerY);
  center.y = (center.y - 0.5) * aspect + 0.5;

  vec2 tex_coord = uv;
    tex_coord.y = (tex_coord.y - 0.5) * aspect + 0.5;
  float dist = distance(tex_coord, center);

  if (progress - width <= dist && dist <= progress + width) {
    float diff = dist - progress;
    float scale_diff = 1.0 - pow(abs(diff * expand), distortion);
    float dt = diff * scale_diff;

    vec2 dir = normalize(tex_coord - center);

    tex_coord += ((dir * dt) / (progress * dist * 40.0));
    gl_FragColor = texture2D(screenTexture, vec2(tex_coord.x, (tex_coord.y - 0.5) / aspect + 0.5));

    gl_FragColor += (gl_FragColor * scale_diff) / (progress * dist * 40.0);
  } else {
    gl_FragColor = texture2D(screenTexture, vec2(tex_coord.x, (tex_coord.y - 0.5) / aspect + 0.5));
  }
}`,
  vignette: `#version 100
precision mediump float;

varying lowp vec2 uv;
uniform vec2 screenSize;
uniform sampler2D screenTexture;

uniform vec4 color; // %0.0, 0.0, 0.0, 1.0%
uniform float extend; // %0.25% 0..1
uniform float radius; // %15.0%

void main() {
  vec2 new_uv = uv * (1.0 - uv.yx);
  float vig = new_uv.x * new_uv.y * radius;
  vig = pow(vig, extend);
  gl_FragColor = mix(color, texture2D(screenTexture, uv), vig);
}`,
};

// Phira's vertex shader (core/effect.rs): `uv` spans the part of the screen drawn over, (0, 0) at its bottom left
const VERTEX = `attribute vec2 position;
uniform vec2 UVScale;
varying vec2 uv;
void main() {
  gl_Position = vec4(position * 2.0 - 1.0, 0.0, 1.0);
  uv = (position - 0.5) * UVScale + 0.5;
}`;

const DEFAULT = /uniform\s+(\w+)\s+(\w+);\s+\/\/\s+%([^%]+)%/g;
const SIZES: Partial<Record<string, number>> = { float: 1, vec2: 2, vec4: 4 };

// the defaults a shader writes after its uniforms, nothing when one can't be read (Phira refuses the chart)
function defaults(source: string) {
  const found: [string, Float32Array][] = [];
  for (const [, type = "", name = "", text = ""] of source.matchAll(DEFAULT)) {
    const value = text.split(",").map(Number);
    if (value.length !== SIZES[type] || value.some(Number.isNaN)) return undefined;
    found.push([name, new Float32Array(value)]);
  }
  return found;
}

function uniform(gl: WebGLRenderingContext, at: WebGLUniformLocation | null, v: Float32Array) {
  if (v.length === 1) gl.uniform1fv(at, v);
  else if (v.length === 2) gl.uniform2fv(at, v);
  else if (v.length === 3) gl.uniform3fv(at, v);
  else gl.uniform4fv(at, v);
}

type Pass = {
  effect: Effect;
  program: WebGLProgram;
  defaults: [WebGLUniformLocation | null, Float32Array][];
  vars: [WebGLUniformLocation | null, Uint32Array, Float32Array][];
  time: WebGLUniformLocation | null;
  screenSize: WebGLUniformLocation | null;
  uvScale: WebGLUniformLocation | null;
};

// `at` in the chart's ticks
const runs = ({ effect }: Pass, at: number, global: boolean) =>
  effect.global === global && effect.start <= at && at < effect.end;

// a var's values at a time, as coo gives them: a uniform has 4 at most
const sampled = new Float64Array(4);

// CSS pixels of the background a pixel of its blurred copy stands for, as the player's blur(0.625rem)
const BLUR = 20;

const UNREADABLE = "A uniform's default, its // %value% comment, can't be read.";

/** a shader and its compile log, "" when it compiled */
function compiled(gl: WebGLRenderingContext, type: number, source: string) {
  const made = gl.createShader(type)!;
  gl.shaderSource(made, source);
  gl.compileShader(made);
  const ok = gl.getShaderParameter(made, gl.COMPILE_STATUS) || gl.isContextLost();
  return [made, ok ? "" : gl.getShaderInfoLog(made) || "compile failed"] as const;
}

let checker: WebGLRenderingContext | null | undefined;
/** why a fragment shader of an effect can't run, "" when it can (or there is no WebGL to tell) */
export function shaderLog(source: string) {
  if (!defaults(source)) return UNREADABLE;
  checker ??= document.createElement("canvas").getContext("webgl");
  if (!checker) return "";
  const [shader, log] = compiled(checker, checker.FRAGMENT_SHADER, source);
  checker.deleteShader(shader);
  return log;
}

/** a chart's shader passes over the player's canvas, in WebGL. a shader that doesn't compile is left out, its log in
 * `failed` */
export class Effects {
  private passes: Pass[] = [];
  private source: WebGLTexture;
  // passes write into one and read the other, as Phira's targets of the screen's size, which are RGB
  private targets: { texture: WebGLTexture; buffer: WebGLFramebuffer }[];
  private back?: HTMLCanvasElement;
  private vertex: WebGLShader;
  private programs = new Map<string, WebGLProgram | undefined>();
  private bpm = 0;
  /** why each shader that doesn't run doesn't, by its source */
  readonly failed = new Map<string, string>();

  constructor(
    private gl: WebGLRenderingContext,
    private files: Map<string, string | undefined>,
    private image?: HTMLImageElement,
  ) {
    const texture = () => {
      const made = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, made);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return made;
    };
    this.source = texture();
    this.targets = [texture(), texture()].map((made) => {
      const buffer = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made, 0);
      return { texture: made, buffer };
    });
    // the canvas is uploaded upside down so (0, 0) is its bottom left, as on Phira's targets
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.vertex = compiled(gl, gl.VERTEX_SHADER, VERTEX)[0];
  }

  /** the passes of a chart's effects, each a preset or a file. programs are kept across charts, an editor
   * calls this once per change */
  use(chart: Chart) {
    const { gl } = this;
    this.bpm = chart.bpm;
    this.passes = [];
    const list = (chart.effects ?? []).map(
      (effect) =>
        [effect, effect.shader ? PRESETS[effect.shader] : this.files.get(effect.file!)] as const,
    );
    // programs are shared by source and keep what the last pass gave them, where Phira gives each effect its own,
    // zero for the vars it doesn't set: the vars of each source, with their sizes
    const vars = new Map<string, Map<string, number>>();
    for (const [effect, source] of list) {
      if (!source) continue;
      const sizes = vars.get(source) ?? new Map<string, number>();
      for (const [name, components] of effect.vars)
        if (components.length) sizes.set(name, components.length);
      vars.set(source, sizes);
    }
    for (const [effect, source] of list) {
      if (!source) continue;
      const values = defaults(source);
      if (!values) this.failed.set(source, UNREADABLE);
      const program = values && this.program(source);
      if (!program) continue;
      const at = (name: string) => gl.getUniformLocation(program, name);
      const own = effect.vars.filter(([, components]) => components.length);
      const set = new Set([...values, ...own].map(([name]) => name));
      const zeros = [...vars.get(source)!]
        .filter(([name]) => !set.has(name))
        .map(([name, size]) => [name, new Float32Array(size)] as const);
      this.passes.push({
        effect,
        program,
        defaults: [...values, ...zeros].map(([name, value]) => [at(name), value]),
        vars: own.map(([name, components]) => [
          at(name),
          components,
          new Float32Array(components.length),
        ]),
        time: at("time"),
        screenSize: at("screenSize"),
        uvScale: at("UVScale"),
      });
    }
  }

  private program(fragment: string) {
    if (this.programs.has(fragment)) return this.programs.get(fragment);
    const { gl } = this;
    const [shader, log] = compiled(gl, gl.FRAGMENT_SHADER, fragment);
    let program: WebGLProgram | undefined = gl.createProgram()!;
    gl.attachShader(program, this.vertex);
    gl.attachShader(program, shader);
    gl.bindAttribLocation(program, 0, "position");
    gl.linkProgram(program);
    const failed =
      log ||
      (gl.getProgramParameter(program, gl.LINK_STATUS) || gl.isContextLost()
        ? ""
        : gl.getProgramInfoLog(program) || "link failed");
    if (failed) {
      this.failed.set(fragment, failed);
      console.warn("an effect's shader doesn't run:", failed);
      program = undefined;
    }
    this.programs.set(fragment, program);
    return program;
  }

  /** the background as the player's CSS shows it (blurred, scaled 1.05, darkened to BACKGROUND), for the canvas to
   * hold: drawn small and back up, as Safari's canvas has no filter */
  backdrop(W: number, H: number, dpr: number) {
    if (!this.image) return undefined;
    if (this.back?.width === W && this.back.height === H) return this.back;
    const small = document.createElement("canvas");
    small.width = Math.ceil(W / (BLUR * dpr));
    small.height = Math.ceil(H / (BLUR * dpr));
    const { naturalWidth: iw, naturalHeight: ih } = this.image;
    const k = Math.max(small.width / iw, small.height / ih) * 1.05;
    const c = small.getContext("2d")!;
    c.imageSmoothingQuality = "high";
    c.drawImage(
      this.image,
      (small.width - iw * k) / 2,
      (small.height - ih * k) / 2,
      iw * k,
      ih * k,
    );
    this.back ??= document.createElement("canvas");
    [this.back.width, this.back.height] = [W, H];
    const b = this.back.getContext("2d")!;
    b.imageSmoothingQuality = "high";
    b.drawImage(small, 0, 0, W, H);
    b.fillStyle = `rgb(0 0 0 / ${1 - BACKGROUND})`;
    b.fillRect(0, 0, W, H);
    return this.back;
  }

  /** runs the passes of that kind on at t over the box from (x, y) of the canvas, or all of it for global ones,
   * each reading what the last drew, and draws the result back */
  run(
    ctx: CanvasRenderingContext2D,
    t: number,
    global: boolean,
    x: number,
    y: number,
    w: number,
    h: number,
  ) {
    const { gl, passes } = this;
    const tick = ticksOf(this.bpm, t);
    let last = -1;
    for (let i = 0; i < passes.length; i++) if (runs(passes[i]!, tick, global)) last = i;
    if (last < 0 || gl.isContextLost()) return;
    const { canvas } = ctx;
    const [W, H] = [canvas.width, canvas.height];
    if (gl.canvas.width !== W || gl.canvas.height !== H) this.resize(W, H);
    if (global) [x, y, w, h] = [0, 0, W, H];
    gl.bindTexture(gl.TEXTURE_2D, this.source);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, canvas);
    gl.viewport(x, H - y - h, w, h);
    let into = 0;
    for (let i = 0; i <= last; i++) {
      const pass = passes[i]!;
      if (!runs(pass, tick, global)) continue;
      const target = this.targets[into]!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, i === last ? null : target.buffer);
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's, not a React hook
      gl.useProgram(pass.program);
      for (const [at, value] of pass.defaults) uniform(gl, at, value);
      for (const [at, components, value] of pass.vars) {
        tracks.valuesAt(components, tick, sampled);
        value.set(sampled.subarray(0, value.length));
        uniform(gl, at, value);
      }
      gl.uniform1f(pass.time, t);
      gl.uniform2f(pass.screenSize, W, H);
      gl.uniform2f(pass.uvScale, w / W, h / H);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindTexture(gl.TEXTURE_2D, target.texture);
      into ^= 1;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(gl.canvas, x, y, w, h, x, y, w, h);
  }

  private resize(W: number, H: number) {
    const { gl } = this;
    [gl.canvas.width, gl.canvas.height] = [W, H];
    gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 1);
    for (const { texture, buffer } of this.targets) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    // what a pass reads keeps an alpha of 1, as Phira's targets have none
    gl.colorMask(true, true, true, false);
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

/** a chart's effects once its shader files are in, drawn over `background` (none in the dark). nothing without
 * WebGL */
export async function loadEffects(
  chart: Chart,
  shaders: Record<string, string>,
  background: string | undefined,
) {
  const files = new Map(
    await Promise.all(
      Object.entries(shaders).map(async ([name, url]) => {
        const res = await fetch(url).catch(() => undefined);
        return [name, res?.ok ? await res.text() : undefined] as const;
      }),
    ),
  );
  const image = background === undefined ? undefined : new Image();
  if (image) {
    image.src = background!;
    await image.decode().catch(() => undefined);
  }
  const gl = document
    .createElement("canvas")
    .getContext("webgl", { alpha: false, antialias: false, depth: false });
  if (!gl) return undefined;
  const effects = new Effects(gl, files, image?.complete && image.naturalWidth ? image : undefined);
  effects.use(chart);
  return effects;
}

import { MOD_COLORS, MOD_PATHS } from "../components/modifiers";
import { rankOf, score7 } from "../components/primitives";
import {
  activeMods,
  type BlockPose,
  blockPose,
  clamp,
  enabled,
  type Judgement,
  type ModId,
  type NoteType,
  noteAlpha,
  type RawBlockArea,
  totalOf,
  chart as tracks,
  type UiPart,
  visible,
} from "../coo";
import {
  type Chart,
  countUpTo,
  type Drawn,
  type Line,
  lineFloor,
  linePose,
  type Note,
  ticksOf,
  trackAt,
  type Video,
} from "./chart";
import type { Effects } from "./effects";

const NOTES = [
  "tap",
  "tap-hl",
  "drag",
  "drag-hl",
  "flick",
  "flick-hl",
  "hold-head",
  "hold-head-hl",
  "hold-body",
  "hold-body-hl",
  "hold-end",
] as const;
export type Art = Record<(typeof NOTES)[number], HTMLImageElement>;

/** an image a line shows */
export type Texture = CanvasImageSource & { width: number; height: number };
/** a GIF's frames on `sheet`, `columns` across and `frameW` by `frameH` each, `width` by `height` as the chart shows
 * them and each shown its delay in ms */
export type Frames = {
  sheet: Texture;
  columns: number;
  frameW: number;
  frameH: number;
  width: number;
  height: number;
  delays: number[];
  total: number;
};
/** what the player draws a chart with besides the notes' art: the files it names once loaded, where its box starts on
 * a larger canvas, the background when the canvas holds it, and the effects reading it */
export interface Stage {
  textures: Map<string, Texture>;
  gifs: Map<string, Frames>;
  videos: Map<string, HTMLVideoElement>;
  x: number;
  y: number;
  backdrop?: CanvasImageSource;
  effects?: Effects;
}
// how bright the background is around the box: Phira darkens all of it by 0.3, then the box by the chart's dim. this
// keeps our 0.3 in the box at Phira's usual dim of 0.6
export const BACKGROUND = 0.75;

/** the box a chart is drawn in on a W by H canvas, as Phira's play area (resource.rs): its shape, centred, no wider
 * than the canvas unless forced */
export function boxOf({ aspect = 16 / 9, forceAspect }: Chart, W: number, H: number) {
  const shape = forceAspect ? aspect : Math.min(aspect, W / H);
  const [w, h] = H * shape > W ? [W, W / shape] : [H * shape, H];
  return [Math.round((W - w) / 2), Math.round((H - h) / 2), Math.trunc(w), Math.trunc(h)] as const;
}

// plain, then highlighted when another note falls at the same time
const NOTE_ART = {
  1: ["tap", "tap-hl"],
  2: ["drag", "drag-hl"],
  4: ["flick", "flick-hl"],
} as Record<number, readonly [(typeof NOTES)[number], (typeof NOTES)[number]]>;

// a replay's judgement, without one every note is drawn as hit on time
export interface Play {
  // hit: when it was hit (a hold's head, even when dropped later), end: when its judgement came
  judged: Map<Note, { judgement: Judgement; hit?: number; end: number }>;
  state: (t: number) => {
    combo: number;
    score: number;
    maxcombo: number;
    counts: [number, number, number, number];
  };
  // only hits with a timing (not drags and flicks): ms late (negative early) and osu!'s running average
  timing: {
    at: number;
    ms: number;
    judgement: Exclude<Judgement, "miss">;
    average: number;
    type: NoteType;
  }[];
  windows: [number, number, number];
  mods: number;
}

// note sprite width, hold end cap height and highlighted hold body width, in texture pixels
export const NOTE_W = 989;
export const HOLD_CAP = 50;
export const HOLD_BODY_HL_W = 1060;
// a line unit is UNIT_X of the screen's width, which is ART_W texture pixels
export const UNIT_X = 0.05625;
export const ART_W = 8080;
// the game's lines: yellow while all perfect, blue once a good came, white once the combo broke
const LINE_COLORS = { ap: "#feffa9", fc: "#a2eeff", none: "#fff" };
const LINE_THICKNESS = 7.5;
// Re:PhiEdit measures a line's image in pixels of a screen this wide, and Phira writes a line's text this high
const RPE_W = 1350;
const TEXT_SIZE = 0.04;

const HIT_LIFE = 0.5;
const HIT_FRAMES = 30;
const HIT_TINT = "255 236 160";
// the timing bar of the Phigros++ HUD (mod/mods/hud.lua), scaled to this score font
export const JUDGE_COLORS = { perfect: "#ffeca0", good: "#a2eeff", bad: "#e2696d" };
const BAR = { length: 510, thickness: 3.6, tick: 19.4, ticks: 50, y: 985 };
const GOOD_TINT = "160 225 255";
// a good, bad or missed note glows in these, as in the game's replay player (mod/phigrospp/lua/player.lua)
const MARKS = { good: "#4080ff", bad: "#ff4040" };
const GLOW = 100; // how far a glow reaches, in texture pixels
const MISSED_LIFE = 0.25; // a missed note fades out past its line
const HIT_ALPHA = 0.88;
const HIT_SCALE = 6;

const HUD_FONT = '"Saira HUD", Saira, sans-serif';
const MOD = { x: 30, y: 34, size: 54, step: 62 }; // the modifiers' plates in the HUD's 1080 high units

function image(src: string) {
  const img = new Image();
  img.src = src;
  return img.decode().then(() => img);
}

let artLoading: Promise<Art> | undefined;
export function loadArt() {
  artLoading ??= Promise.all([
    Promise.all(NOTES.map(async (name) => [name, await image(`/player/${name}.png`)] as const)),
    document.fonts.load(`40px ${HUD_FONT}`),
  ]).then(
    ([entries]) => Object.fromEntries(entries) as Art,
    (error) => {
      artLoading = undefined;
      throw error;
    },
  );
  return artLoading;
}

function pose(line: Line, t: number, W: number, H: number, x0: number, y0: number) {
  const at = linePose(line, t);
  return { ...at, x: at.x * W + x0, y: at.y * H + y0 };
}

// how a drawn line shows at `at`, its line's ticks: its alpha, its colour when the chart gives one, and its size
const rgb = new Float64Array(3);
function look(drawn: Drawn, at: number) {
  if (drawn.color) tracks.valuesAt(drawn.color, at, rgb);
  return {
    alpha: clamp(trackAt(drawn.alpha, at)),
    color: drawn.color && `rgb(${rgb.map((v) => Math.round(v * 255)).join(" ")})`,
    sx: trackAt(drawn.scaleX, at),
    sy: trackAt(drawn.scaleY, at),
  };
}

// the frame a GIF shows once it played p times (Phira's GifFrames)
function frameAt({ delays, total }: Frames, p: number) {
  let ms = Math.floor(Math.max(0, p) * total) % total;
  let i = 0;
  while (i < delays.length - 1 && ms >= delays[i]!) ms -= delays[i++]!;
  return i;
}

// Phira's brush, by its drawn line: a canvas as large as the player's, where it stamps a disc of its radius in the
// line's colour each frame it's above 0, at the line's alpha times 2.55. a radius of 0 or below wipes it
const trails = new WeakMap<Drawn, { canvas: HTMLCanvasElement; at: number; painted: boolean }>();

function brush(
  ctx: CanvasRenderingContext2D,
  drawn: Drawn,
  at: number,
  radius: number,
  alpha: number,
  color: string | undefined,
) {
  const { width, height } = ctx.canvas;
  let trail = trails.get(drawn);
  // a seek back or a resized player starts over
  if (!trail || at < trail.at || trail.canvas.width !== width || trail.canvas.height !== height) {
    trail = { canvas: document.createElement("canvas"), at, painted: false };
    trail.canvas.width = width;
    trail.canvas.height = height;
    trails.set(drawn, trail);
  }
  trail.at = at;
  const paint = trail.canvas.getContext("2d")!;
  if (radius <= 0) {
    if (trail.painted) paint.clearRect(0, 0, width, height);
    trail.painted = false;
  } else {
    paint.setTransform(ctx.getTransform());
    paint.globalAlpha = Math.min(1, alpha * 2.55);
    paint.fillStyle = color ?? "#fff";
    paint.beginPath();
    paint.arc(0, 0, radius, 0, Math.PI * 2);
    paint.fill();
    trail.painted = true;
  }
  if (!trail.painted) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(trail.canvas, 0, 0);
  ctx.restore();
}

// a line's image, its text (the last one that came), its brush or the plain line, in the line's frame, at its ticks
function drawLine(
  ctx: CanvasRenderingContext2D,
  drawn: Drawn,
  at: number,
  W: number,
  H: number,
  lineColor: string,
  stage?: Stage,
) {
  const { alpha, color, sx, sy } = look(drawn, at);
  ctx.scale(sx, sy);
  if (drawn.brush !== undefined) {
    const radius = (trackAt(drawn.brush, at) * W) / RPE_W;
    return brush(ctx, drawn, at, radius, alpha, color);
  }
  if (alpha <= 0 || drawn.ui) return;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color ?? "#fff";
  const gif = drawn.gif !== undefined && drawn.texture ? stage?.gifs.get(drawn.texture) : undefined;
  const image = drawn.texture && stage?.textures.get(drawn.texture);
  if (gif) {
    const i = frameAt(gif, trackAt(drawn.gif, at));
    const [w, h] = [(gif.width / RPE_W) * W, (gif.height / RPE_W) * W];
    const [fw, fh] = [gif.frameW, gif.frameH];
    const column = i % gif.columns;
    ctx.drawImage(
      gif.sheet,
      column * fw,
      ((i - column) / gif.columns) * fh,
      fw,
      fh,
      -w / 2,
      -h / 2,
      w,
      h,
    );
  } else if (image) {
    const [w, h] = [(image.width / RPE_W) * W, (image.height / RPE_W) * W];
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
  } else if (drawn.text) {
    const size = TEXT_SIZE * W;
    const lines = drawn.text[countUpTo(drawn.text, at, (step) => step.time) - 1]?.text.split("\n");
    ctx.font = `${size}px ${HUD_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const [i, text] of (lines ?? []).entries())
      ctx.fillText(text, 0, (i - (lines!.length - 1) / 2) * size);
  } else if (!drawn.texture) {
    // as long as Phira draws a line: 4000 pixels of Re:PhiEdit's screen
    const thickness = (H * LINE_THICKNESS) / 1080;
    const half = (W * 2000) / RPE_W;
    ctx.fillStyle = color ?? lineColor;
    ctx.fillRect(-half, -thickness / 2, half * 2, thickness);
  }
}

// the videos playing at t in the box from (x0, y0): cropped to fill it, whole inside it or stretched to it. a black
// veil under each makes Phira's rgb * (1 - dim) at its alpha over what's below. `tick` is the chart's at t
function drawVideos(
  ctx: CanvasRenderingContext2D,
  videos: Video[],
  loaded: Map<string, HTMLVideoElement>,
  t: number,
  tick: number,
  x0: number,
  y0: number,
  W: number,
  H: number,
) {
  for (const video of videos) {
    const element = loaded.get(video.file);
    const at = t - video.s;
    // mid-seek a video still shows its last frame
    if (
      !element ||
      (element.readyState < 2 && !element.seeking) ||
      at < 0 ||
      at >= element.duration
    )
      continue;
    const alpha = clamp(trackAt(video.alpha, tick));
    const dim = clamp(trackAt(video.dim, tick));
    const { videoWidth: vw, videoHeight: vh } = element;
    const fit = video.scale === "fit";
    const k = (video.scale === "inside" ? Math.min : Math.max)(W / vw, H / vh);
    const sw = fit ? vw : Math.min(vw, W / k);
    const sh = fit ? vh : Math.min(vh, H / k);
    const dw = fit ? W : sw * k;
    const dh = fit ? H : sh * k;
    const dx = x0 + (W - dw) / 2;
    const dy = y0 + (H - dh) / 2;
    ctx.globalAlpha = alpha * dim && (alpha * dim) / (1 - alpha + alpha * dim);
    ctx.fillStyle = "#000";
    ctx.fillRect(dx, dy, dw, dh);
    ctx.globalAlpha = alpha * (1 - dim);
    ctx.drawImage(element, (vw - sw) / 2, (vh - sh) / 2, sw, sh, dx, dy, dw, dh);
  }
  ctx.globalAlpha = 1;
}

// the game uses shaders: here enabled areas are a veil (normal xor subtract, like touches), the others an outline
// that fades in as they appear and brightens just before they enable
const BLOCK_VEIL = "rgba(255, 255, 255, 0.22)";
const BLOCK_EDGE = "255 255 255";
const BLOCK_READY = 0.5;
let veil: HTMLCanvasElement | undefined;

function drawBlocks(
  ctx: CanvasRenderingContext2D,
  blocks: RawBlockArea[],
  t: number,
  W: number,
  H: number,
  x0: number,
  y0: number,
) {
  const shown = blocks.filter((b) => visible(b, t));
  if (!shown.length) return;
  veil ??= document.createElement("canvas");
  [veil.width, veil.height] = [W, H];
  const mask = veil.getContext("2d")!;
  const place = (c: CanvasRenderingContext2D, p: BlockPose, ox: number, oy: number) => {
    const r = (p.rot * Math.PI) / 180;
    c.setTransform(
      Math.cos(r),
      -Math.sin(r),
      Math.sin(r),
      Math.cos(r),
      ox + W / 2 + p.x,
      oy + H / 2 - p.y,
    );
  };
  ctx.lineWidth = Math.max(1, H / 360);
  for (const subtract of [false, true])
    for (const b of shown) {
      if (b.isSubtract !== subtract) continue;
      const p = blockPose(b, t, W, H);
      if (enabled(b, t)) {
        mask.globalCompositeOperation = subtract ? "xor" : "source-over";
        place(mask, p, 0, 0);
        mask.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      const ready = !enabled(b, t) && t >= b.enableTime - BLOCK_READY && t < b.enableTime;
      const shownFor = enabled(b, b.appearTime) ? 1 : Math.min(1, (t - b.appearTime) / BLOCK_READY);
      const alpha = (enabled(b, t) ? 0.9 : ready ? 0.6 : 0.3) * shownFor;
      ctx.strokeStyle = `rgb(${BLOCK_EDGE} / ${alpha})`;
      ctx.setLineDash(subtract ? [ctx.lineWidth * 4, ctx.lineWidth * 3] : []);
      place(ctx, p, x0, y0);
      ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
    }
  ctx.setLineDash([]);
  mask.setTransform(1, 0, 0, 1, 0, 0);
  mask.globalCompositeOperation = "source-in";
  mask.fillStyle = BLOCK_VEIL;
  mask.fillRect(0, 0, W, H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(veil, x0, y0);
}

function noise(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

// redraws the game's 30 frame hit effect sheet, in its pixels (`unit` canvas pixels each)
function drawHit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  p: number,
  unit: number,
  seed: number,
  tint: string,
) {
  const frame = p * HIT_FRAMES;
  const tone = (alpha: number) => `rgb(${tint} / ${alpha})`;
  // lit from the top left, like the sheet
  const light = (near: number, far: number) => {
    const gradient = ctx.createLinearGradient(-90, -90, 90, 90);
    gradient.addColorStop(0, tone(near));
    gradient.addColorStop(1, tone(far));
    return gradient;
  };
  const fade = HIT_ALPHA * clamp((HIT_FRAMES - frame) / 8);
  const side = 86 * (1 - Math.exp(-frame / 2.4)) + 0.2 * frame; // half the square's
  const corner = 68 + 44 * (1 - Math.exp((1 - frame) / 1.6)) + 0.2 * (frame - 1);
  const band = frame < 8 ? 68.2 - 6.2 * frame : Math.max(1.5, 18.6 * Math.exp((8 - frame) / 5));
  const hole = Math.max(0, corner - band);
  const turn = ((25 * p - 120) * Math.PI) / 180;
  ctx.setTransform(unit, 0, 0, unit, x, y);
  ctx.globalAlpha = fade * clamp(frame);
  ctx.fillStyle = light(0.36, 0.03);
  ctx.beginPath();
  for (const reach of [corner, hole]) {
    ctx.moveTo(0, -reach);
    ctx.lineTo(reach, 0);
    ctx.lineTo(0, reach);
    ctx.lineTo(-reach, 0);
    ctx.closePath();
  }
  ctx.fill("evenodd");
  ctx.strokeStyle = light(0.85, 0.12);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-side, -side, side * 2, side * 2);
  ctx.globalAlpha = fade * clamp(frame - 1.5);
  ctx.lineWidth = 4;
  for (const half of [0, Math.PI]) {
    ctx.beginPath();
    ctx.arc(0, 0, side * 0.83, turn + half, turn + half + 1.6);
    ctx.stroke();
  }
  ctx.globalAlpha = fade;
  ctx.fillStyle = tone(0.12 * clamp((frame - 5) / 2));
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = light(0.95, 0.6);
  ctx.beginPath();
  ctx.arc(0, 0, 5 + 36 * Math.exp(-frame / 5), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1 - p;
  ctx.fillStyle = tone(1);
  const size = 30 * (((0.2078 * p - 1.6524) * p + 1.6399) * p + 0.4988);
  for (let i = 0; i < 4; i++) {
    const reach = (185 + 80 * noise(seed + i)) * ((9 * p) / (8 * p + 1));
    const angle = 2 * Math.PI * noise(seed * 7 + i);
    ctx.fillRect(
      Math.cos(angle) * reach - size / 2,
      Math.sin(angle) * reach - size / 2,
      size,
      size,
    );
  }
}

// a sprite times a note's colour, made once per colour: a canvas has no vertex colour
const tinted = new Map<string, HTMLCanvasElement>();
function sprite(art: Art, name: keyof Art, tint?: number[]): Texture {
  if (!tint) return art[name];
  const key = `${name} ${tint}`;
  let made = tinted.get(key);
  if (!made) {
    const img = art[name];
    made = document.createElement("canvas");
    [made.width, made.height] = [img.width, img.height];
    const c = made.getContext("2d")!;
    c.drawImage(img, 0, 0);
    c.globalCompositeOperation = "multiply";
    c.fillStyle = `rgb(${tint.map((v) => v * 255).join(" ")})`;
    c.fillRect(0, 0, img.width, img.height);
    c.globalCompositeOperation = "destination-in";
    c.drawImage(img, 0, 0);
    tinted.set(key, made);
  }
  return made;
}

// a note drawn after glow() casts its shape blurred in the mark's colour, drawn twice to be as strong as the game's
function glow(ctx: CanvasRenderingContext2D, mark: string, k: number) {
  ctx.shadowColor = mark;
  ctx.shadowBlur = GLOW * k;
}

function unglow(ctx: CanvasRenderingContext2D) {
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  art: Art,
  chart: Chart,
  t: number,
  W: number,
  H: number,
  play?: Play,
  stage?: Stage,
  // notes a replay doesn't hit perfect are drawn in their judgement's colour from the start
  marked = false,
) {
  const x0 = stage?.x ?? 0;
  const y0 = stage?.y ?? 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (stage?.backdrop) ctx.drawImage(stage.backdrop, 0, 0);
  else ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  clip(ctx, chart, x0, y0, W, H);
  if (chart.dim !== undefined) {
    ctx.globalAlpha = clamp(chart.dim);
    ctx.fillStyle = "#000";
    ctx.fillRect(x0, y0, W, H);
    ctx.globalAlpha = 1;
  }
  if (chart.videos && stage)
    drawVideos(ctx, chart.videos, stage.videos, t, ticksOf(chart.bpm, t), x0, y0, W, H);
  const unitX = W * UNIT_X;
  const unitY = H * 0.6;
  const k = W / ART_W; // canvas pixels per texture pixel
  const put = (img: Texture, x: number, y: number, wide: number) =>
    ctx.drawImage(
      img,
      x - (img.width * k * wide) / 2,
      y - (img.height * k) / 2,
      img.width * k * wide,
      img.height * k,
    );
  const hits: { x: number; y: number; p: number; seed: number; good: boolean; tint?: number[] }[] =
    [];
  const hitAt = (line: Line, n: Note, when: number, good = false) => {
    const at = pose(line, when, W, H, x0, y0);
    hits.push({
      x: at.x + at.cos * n.x * unitX,
      y: at.y + at.sin * n.x * unitX,
      p: (t - when) / HIT_LIFE,
      seed: noise(when + n.x),
      good,
      tint: n.hitTint,
    });
  };
  const mods = play?.mods ?? 0;
  const state = play?.state(t);
  const combo = mods ? state!.combo : 0;
  const [, goods, bads, misses] = state?.counts ?? [0, 0, 0, 0];
  const lineColor = bads + misses ? LINE_COLORS.none : goods ? LINE_COLORS.fc : LINE_COLORS.ap;
  // Hidden and Flashlight show a note by how far it is from its line, in screen heights (unitY is 0.6 of one)
  const shown = (y: number) => noteAlpha(mods, y * 0.6, combo);
  // the game draws notes above every line and its image, so all lines go first
  const poses = chart.order.map((line) => pose(line, t, W, H, x0, y0));
  chart.order.forEach((line, i) => {
    const { x: lx, y: ly, cos, sin } = poses[i]!;
    const alpha = clamp(poses[i]!.alpha);
    ctx.setTransform(cos, sin, -sin, cos, lx, ly);
    if (alpha > 0) {
      const thickness = (H * LINE_THICKNESS) / 1080;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = lineColor;
      ctx.fillRect(-W * 3, -thickness / 2, W * 6, thickness);
    }
    if (line.drawn) drawLine(ctx, line.drawn, ticksOf(line.bpm, t), W, H, lineColor, stage);
  });
  ctx.globalAlpha = 1;
  chart.order.forEach((line, i) => {
    const { x: lx, y: ly, cos, sin } = poses[i]!;
    const floor = lineFloor(line, t);
    const every = 30 / line.bpm; // holds burst every half beat while held
    const at = ticksOf(line.bpm, t);
    const hidden = line.hide !== undefined && tracks.inside(line.hide, at);
    const { below, control } = line;
    const tilt =
      line.incline !== undefined && Math.sin((trackAt(line.incline, at) * Math.PI) / 180);

    for (const n of line.notes) {
      const since = t - n.sec;
      // a hold bursts while held, a note never hit fades out
      const judged = play?.judged.get(n);
      const good = judged?.judgement === "good";
      const mark =
        marked && judged && judged.judgement !== "perfect"
          ? MARKS[good ? "good" : "bad"]
          : undefined;
      const hit = play || n.fake ? (judged?.judgement === "bad" ? undefined : judged?.hit) : n.sec;
      const release = Math.min(
        n.sec + n.holdSec,
        judged?.judgement === "miss" ? judged.end : Number.POSITIVE_INFINITY,
      );
      if (hit !== undefined && n.type === 3 && t >= hit && t < release + HIT_LIFE) {
        const last = Math.floor((Math.min(t, release) - hit) / every);
        for (let i = Math.max(0, Math.ceil((t - hit - HIT_LIFE) / every)); i <= last; i++)
          hitAt(line, n, hit + i * every, good);
      } else if (hit !== undefined && n.type !== 3 && t >= hit && t - hit < HIT_LIFE)
        hitAt(line, n, hit, good);
      if (hidden) continue;
      // a line that isn't a cover (`below`) shows its notes behind it until judged, unfaded, and its fakes go on
      // past it (Phira's show_below)
      const fading = play && !n.fake && hit === undefined && since > 0 && !below;
      if (
        fading
          ? since > MISSED_LIFE
          : n.type === 3
            ? since >= n.holdSec
            : n.fake
              ? since >= 0 && !below
              : hit !== undefined
                ? t >= hit
                : below && judged !== undefined && t >= judged.end
      )
        continue;
      const offset = n.yOffset ?? 0;
      // the game's margin for a note resting on its line: a float's step grows with the floor position
      const resting = Math.abs(n.fp - floor) <= Math.max(n.fp / 6e6, 0.001);
      // Phira's control lists take the note's distance to its line without its own speed
      const d = control ? n.fp - floor + (n.type === 3 ? 0 : offset / n.speed) : 0;
      const pace = control?.speed ? tracks.curveAt(control.speed, d) : 1;
      // a note with a visible time shows from that long before its own only
      const seen = -since > (n.visibleTime ?? Number.POSITIVE_INFINITY) ? 0 : (n.alpha ?? 1);
      ctx.globalAlpha =
        (fading ? 1 - since / MISSED_LIFE : 1) *
        seen *
        (control?.alpha ? tracks.curveAt(control.alpha, d) : 1);
      const wide = (n.size ?? 1) * (control?.size ? tracks.curveAt(control.size, d) : 1);
      const noteW = NOTE_W * k * wide;
      // notes below the line are drawn in a frame turned by 180 degrees, so "up" always points away from the line
      const sign = n.above ? 1 : -1;
      const x = sign * n.x * unitX;
      ctx.setTransform(sign * cos, sign * sin, -sign * sin, sign * cos, lx, ly);
      if (n.type === 3) {
        const from = since >= 0 ? 0 : n.fp - floor;
        const head = from * pace;
        const tail = ((since >= 0 ? -since * n.speed : from) + n.holdSec * n.speed) * pace;
        if (head < 0 && !resting && since < 0 && !below) continue; // behind its line: hidden until it comes round
        ctx.globalAlpha *= shown(head);
        const bottom = -(head + offset) * unitY;
        const top = -(tail + offset) * unitY;
        const cap = HOLD_CAP * k;
        const bodyW = (n.multi ? HOLD_BODY_HL_W : NOTE_W) * k * wide;
        ctx.drawImage(
          sprite(art, n.multi ? "hold-body-hl" : "hold-body", n.tint),
          x - bodyW / 2,
          top,
          bodyW,
          bottom - top,
        );
        ctx.drawImage(sprite(art, "hold-end", n.tint), x - noteW / 2, top - cap, noteW, cap);
        if (since < 0) {
          // a hold glows around its head only, its body is stretched
          const head = sprite(art, n.multi ? "hold-head-hl" : "hold-head", n.tint);
          if (mark) glow(ctx, mark, k);
          put(head, x, bottom + cap / 2, wide);
          if (mark) {
            put(head, x, bottom + cap / 2, wide);
            unglow(ctx);
          }
        }
        continue;
      }
      const y = (n.fp - floor) * n.speed * pace;
      if (y < 0 && !resting && !fading && !below) continue;
      ctx.globalAlpha *= shown(y);
      // Phira moves a tap, drag or flick along its line by its control and by the line's tilt
      const along =
        (control?.x ? tracks.curveAt(control.x, d) : 1) *
        (tilt ? 1 - 1.5 * tilt * (y + offset) : 1);
      const img = sprite(art, NOTE_ART[n.type]![n.multi ? 1 : 0], n.tint);
      if (mark) glow(ctx, mark, k);
      put(img, x * along, -(y + offset) * unitY, wide);
      if (mark) {
        put(img, x * along, -(y + offset) * unitY, wide);
        unglow(ctx);
      }
    }
  });
  ctx.globalAlpha = 1;
  drawBlocks(ctx, chart.blocks, t, W, H, x0, y0);
  stage?.effects?.run(ctx, t, false, x0, y0, W, H);
  for (const hit of hits)
    drawHit(
      ctx,
      hit.x,
      hit.y,
      hit.p,
      HIT_SCALE * k,
      hit.seed,
      hit.tint
        ? hit.tint.map((c) => Math.round(c * 255)).join(" ")
        : hit.good
          ? GOOD_TINT
          : HIT_TINT,
    );
  ctx.globalAlpha = 1;
  if (chart.aspect) ctx.restore();
}

// a chart giving its shape is drawn inside its box only, as Phira draws it in a viewport. restored by the caller
function clip(
  ctx: CanvasRenderingContext2D,
  chart: Chart,
  x: number,
  y: number,
  W: number,
  H: number,
) {
  if (!chart.aspect) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, W, H);
  ctx.clip();
}

function drawCredit(ctx: CanvasRenderingContext2D, x: number, baseline: number, size: number) {
  const parts = [
    { text: "phigros", font: `500 ${size}px Saira, sans-serif`, color: "#fff" },
    { text: ".", font: `500 ${size}px Saira, sans-serif`, color: "#8fdcff" },
    { text: "tools", font: `300 ${size}px Saira, sans-serif`, color: "rgb(255 255 255 / 0.66)" },
  ];
  const widths = parts.map((part) => {
    ctx.font = part.font;
    return ctx.measureText(part.text).width;
  });
  let left = x - widths.reduce((sum, w) => sum + w, 0) / 2;
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.textAlign = "left";
  parts.forEach((part, i) => {
    ctx.font = part.font;
    ctx.fillStyle = part.color;
    ctx.fillText(part.text, left, baseline);
    left += widths[i]!;
  });
  ctx.restore();
}

// where Phira turns a part of the HUD a line stands for and, unless the chart has its fix (uiFix: it scales where it
// turns), where it scales it: fractions of the part's box across and down (scene/game.rs)
const PIVOTS: Record<UiPart, readonly [number, number, number, number]> = {
  pause: [0, 0, 0.5, 0.5],
  score: [1, 0, 0.5, 0.5],
  combonumber: [0.5, 0.5, 0.5, 0.5],
  combo: [0.5, 0.5, 0.5, 0.5],
  name: [0, 1, 0.5, 0.5],
  level: [1, 1, 0.5, 0.5],
  bar: [0, 0.5, 0, 0.5],
};

type Box = [left: number, top: number, right: number, bottom: number];

export function drawHud(
  ctx: CanvasRenderingContext2D,
  chart: Chart,
  t: number,
  duration: number,
  W: number,
  H: number,
  title: string,
  level: string,
  play?: Play,
  stage?: Stage,
) {
  const px = H / 1080;
  const right = W / px;
  const state = play?.state(t);
  // a part of the HUD a line stands for moves, turns, scales and fades with it, and takes its colour but the bar
  const part = (name: UiPart, [l, top, r, bottom]: Box, draw: () => void) => {
    const line = chart.ui![name]!;
    const at = linePose(line, t);
    const { alpha, color, sx, sy } = look(line.drawn!, ticksOf(line.bpm, t));
    const [tx, ty, gx, gy] = PIVOTS[name];
    const turnX = l + (r - l) * tx;
    const turnY = top + (bottom - top) * ty;
    const growX = chart.uiFix ? turnX : l + (r - l) * gx;
    const growY = chart.uiFix ? turnY : top + (bottom - top) * gy;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (color) ctx.fillStyle = color;
    ctx.translate((at.x - 0.5) * W + turnX, (at.y - 0.5) * H + turnY);
    ctx.transform(at.cos, at.sin, -at.sin, at.cos, 0, 0);
    ctx.translate(growX - turnX, growY - turnY);
    ctx.scale(sx, sy);
    ctx.translate(-growX, -growY);
    draw();
    ctx.restore();
  };
  const combo = state ? state.combo : countUpTo(chart.judged, t, (x) => x);
  type Options = { family?: string; maxWidth?: number };
  const text = (
    str: string,
    x: number,
    y: number,
    size: number,
    align: CanvasTextAlign,
    { family = HUD_FONT, maxWidth }: Options = {},
  ) => {
    ctx.font = `${size * px}px ${family}`;
    ctx.textAlign = align;
    if (maxWidth) ctx.fillText(str, x * px, y * px, maxWidth * px);
    else ctx.fillText(str, x * px, y * px);
  };
  // a text of the HUD, after what `before` draws, which a line may stand for
  const words = (
    name: UiPart,
    str: string,
    x: number,
    y: number,
    size: number,
    align: CanvasTextAlign,
    options?: Options,
    before?: () => void,
  ) => {
    if (!chart.ui?.[name]) {
      before?.();
      return text(str, x, y, size, align, options);
    }
    ctx.font = `${size * px}px ${options?.family ?? HUD_FONT}`;
    ctx.textAlign = align;
    const m = ctx.measureText(str);
    // a text past its max width is squeezed toward where it's aligned
    const k = Math.min(1, ((options?.maxWidth ?? Number.POSITIVE_INFINITY) * px) / m.width);
    const box: Box = [
      x * px - m.actualBoundingBoxLeft * k,
      y * px - m.actualBoundingBoxAscent,
      x * px + m.actualBoundingBoxRight * k,
      y * px + m.actualBoundingBoxDescent,
    ];
    part(name, box, () => {
      before?.();
      text(str, x, y, size, align, options);
    });
  };
  const x0 = stage?.x ?? 0;
  const y0 = stage?.y ?? 0;
  ctx.setTransform(1, 0, 0, 1, x0, y0);
  clip(ctx, chart, 0, 0, W, H);
  ctx.globalAlpha = 1;
  const progress = W * Math.min(1, Math.max(0, t / duration));
  const bar = () => {
    ctx.fillStyle = "rgb(145 145 145 / 0.88)";
    ctx.fillRect(0, 0, progress, 11 * px);
    ctx.fillStyle = "#fff";
    ctx.fillRect(progress - 2 * px, 0, 2 * px, 11 * px); // the progress bar's tip
  };
  if (chart.ui?.bar) part("bar", [0, 0, W, 11 * px], bar);
  else bar();
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "alphabetic";
  const mods = play?.mods ?? 0;
  words(
    "score",
    score7(state ? totalOf(state.score, mods) : (1_000_000 * combo) / chart.noteCount),
    right - 40.5,
    79.2,
    60.6,
    "right",
  );
  // the game's pause button, drawn only for a line standing for it: Phira's two bars, in its units of half the width
  if (chart.ui?.pause) {
    const unit = (right / 2) * px;
    const [w, h, middle, top] = [0.015 * unit, 0.048 * unit, 0.06 * unit, 37.8 * px];
    part("pause", [middle - 1.5 * w, top, middle + 1.5 * w, top + h], () => {
      ctx.fillRect(middle - 1.5 * w, top, w, h);
      ctx.fillRect(middle + 0.5 * w, top, w, h);
    });
  }
  // title and level stop short of the center, where the watermark is. a bar comes before the title
  words("name", title, 48.4, 1043, 42.7, "left", { maxWidth: right / 2 - 190 }, () =>
    ctx.fillRect(30 * px, 1009 * px, 7 * px, 36 * px),
  );
  words("level", level, right - 43.2, 1041, 37.75, "right", { maxWidth: right / 2 - 190 });
  drawCredit(ctx, (right / 2) * px, 1041 * px, 30 * px);
  if (combo >= 3) {
    words("combonumber", String(combo), right / 2, 80, 82, "center");
    words("combo", "combo", right / 2, 117.4, 39, "center", { family: "Saira, sans-serif" });
  }
  if (play && state) drawJudgements(ctx, play, state, t, px, right, text);
  activeMods(mods).forEach(([, id, , , kind], i) => {
    ctx.setTransform(
      MOD.size * px,
      0,
      0,
      MOD.size * px,
      x0 + (MOD.x + i * MOD.step) * px,
      y0 + MOD.y * px,
    );
    ctx.fillStyle = MOD_COLORS[kind]!;
    ctx.beginPath();
    ctx.roundRect(0, 0, 1, 1, 0.15);
    ctx.fill();
    ctx.setTransform(
      (MOD.size * px) / 30,
      0,
      0,
      (MOD.size * px) / 30,
      x0 + (MOD.x + i * MOD.step + MOD.size / 10) * px,
      y0 + (MOD.y + MOD.size / 10) * px,
    );
    ctx.strokeStyle = "#06202b";
    ctx.lineWidth = 2;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.stroke(modPath(id));
  });
  if (chart.aspect) ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// built on first use: Path2D is a browser class
const modPaths: Partial<Record<ModId, Path2D>> = {};
function modPath(id: ModId) {
  modPaths[id] ??= new Path2D(MOD_PATHS[id]);
  return modPaths[id];
}

const outQuint = (x: number) => 1 - (1 - x) ** 5;

function drawJudgements(
  ctx: CanvasRenderingContext2D,
  play: Play,
  state: ReturnType<Play["state"]>,
  t: number,
  px: number,
  right: number,
  text: (str: string, x: number, y: number, size: number, align: CanvasTextAlign) => void,
) {
  const [perfect, good, bad, miss] = state.counts;
  const judged = perfect + good + bad + miss;
  if (judged > 0) {
    const exact = (perfect + 0.65 * good) / judged;
    const fc = bad + miss === 0;
    // the grade if the rest of the chart goes like it did so far
    const pace = 900_000 * exact + (fc ? 100_000 : (100_000 * state.maxcombo) / judged);
    const rank = rankOf(Math.round(pace), fc);
    const accuracy = `${(Math.floor(exact * 10_000) / 100).toFixed(2)}%`;
    const size = 33.3;
    const y = 120;
    text(accuracy, right - 40.5, y, size, "right");
    const grade = right - 40.5 - ctx.measureText(accuracy).width / px - size * 0.35;
    ctx.fillStyle = rank === "φ" ? "#f5f25b" : fc ? "#4f8df5" : "#fff";
    text(rank, grade, rank === "φ" ? y - size * 0.12 : y, size, "right"); // φ sits low in this font
    ctx.fillStyle = "#fff";
  }

  const centre = right / 2;
  const x = (ms: number) => (Math.max(-1, Math.min(1, ms / play.windows[2])) * BAR.length) / 2;
  const rect = (cx: number, cy: number, w: number, h: number) =>
    ctx.fillRect((cx - w / 2) * px, (cy - h / 2) * px, w * px, h * px);
  (["bad", "good", "perfect"] as const).forEach((kind, i) => {
    ctx.fillStyle = JUDGE_COLORS[kind];
    rect(centre, BAR.y, x(play.windows[2 - i]!) * 2, BAR.thickness);
  });
  ctx.fillStyle = "#fff";
  rect(centre, BAR.y, 2, BAR.tick * 0.6);
  // osu! BarHitErrorMeter: a tick fades in over 100 ms, then fades and shrinks over 5 s
  const shown = countUpTo(play.timing, t, (hit) => hit.at);
  for (let i = shown - 1; i >= Math.max(0, shown - BAR.ticks); i--) {
    const hit = play.timing[i]!;
    const age = (t - hit.at) * 1000;
    if (age >= 5100) break;
    const fade = age < 100 ? outQuint(age / 100) : 1 - (age - 100) / 5000;
    const length = age < 100 ? outQuint(age / 100) : 1 - ((age - 100) / 5000) ** 5;
    ctx.globalAlpha = 0.6 * fade;
    ctx.fillStyle = JUDGE_COLORS[hit.judgement];
    rect(centre + x(hit.ms), BAR.y, BAR.thickness, BAR.tick * length);
  }
  ctx.globalAlpha = 1;
  const average = play.timing[shown - 1]?.average ?? 0;
  ctx.fillStyle = "#fff";
  ctx.save();
  ctx.translate((centre + x(average)) * px, (BAR.y + BAR.tick * 0.75) * px);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-3.5 * px, -3.5 * px, 7 * px, 7 * px);
  ctx.restore();
}

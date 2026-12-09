import { MOD_COLORS, MOD_PATHS } from "../components/modifiers";
import { rankOf, score7 } from "../components/primitives";
import type { Judgement } from "../judge";
import { activeMods, clamp, type ModId, noteAlpha, totalOf } from "../modifiers";
import { type BlockPose, blockPose, enabled, visible } from "./blocks";
import {
  type Chart,
  countUpTo,
  type Drawn,
  type Line,
  lineFloor,
  linePose,
  type Note,
  type RawBlockArea,
  type Segment,
  segmentAt,
  type UiPart,
  valueAt,
} from "./chart";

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
  timing: { at: number; ms: number; judgement: Exclude<Judgement, "miss">; average: number }[];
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
const JUDGE_COLORS = { perfect: "#ffeca0", good: "#a2eeff", bad: "#e2696d" };
const BAR = { length: 510, thickness: 3.6, tick: 19.4, ticks: 50, y: 985 };
const GOOD_TINT = "160 225 255";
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
  ]).then(([entries]) => Object.fromEntries(entries) as Art);
  return artLoading;
}

function pose(line: Line, t: number, W: number, H: number) {
  const at = linePose(line, t);
  return { ...at, x: at.x * W, y: at.y * H };
}

const sized = (events: Segment[] | undefined, t: number) =>
  events ? valueAt(segmentAt(events, t), t) : 1;

// how a drawn line shows at t: its alpha, its colour when the chart gives one, and its size
function look(drawn: Drawn, t: number) {
  const tint = drawn.color && segmentAt(drawn.color, t);
  const k = tint && tint.e > tint.s ? clamp((t - tint.s) / (tint.e - tint.s)) : 1;
  const rgb = tint?.a.map((a, i) => Math.round((a + (tint.b[i]! - a) * k) * 255));
  return {
    alpha: clamp(valueAt(segmentAt(drawn.alpha, t), t)),
    color: rgb && `rgb(${rgb.join(" ")})`,
    sx: sized(drawn.scaleX, t),
    sy: sized(drawn.scaleY, t),
  };
}

// a line's image, its text (the last one that came) or the plain line, in the line's frame
function drawLine(
  ctx: CanvasRenderingContext2D,
  drawn: Drawn,
  t: number,
  W: number,
  H: number,
  lineColor: string,
  textures?: Map<string, CanvasImageSource & { width: number; height: number }>,
) {
  const { alpha, color, sx, sy } = look(drawn, t);
  if (alpha <= 0 || drawn.ui) return;
  ctx.globalAlpha = alpha;
  ctx.scale(sx, sy);
  ctx.fillStyle = color ?? "#fff";
  const image = drawn.texture && textures?.get(drawn.texture);
  if (image) {
    const [w, h] = [(image.width / RPE_W) * W, (image.height / RPE_W) * W];
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
  } else if (drawn.text) {
    const size = TEXT_SIZE * W;
    const lines = drawn.text[countUpTo(drawn.text, t, (step) => step.sec) - 1]?.text.split("\n");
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
) {
  const shown = blocks.filter((b) => visible(b, t));
  if (!shown.length) return;
  veil ??= document.createElement("canvas");
  [veil.width, veil.height] = [W, H];
  const mask = veil.getContext("2d")!;
  const place = (c: CanvasRenderingContext2D, p: BlockPose) => {
    const r = (p.rot * Math.PI) / 180;
    c.setTransform(Math.cos(r), -Math.sin(r), Math.sin(r), Math.cos(r), W / 2 + p.x, H / 2 - p.y);
  };
  ctx.lineWidth = Math.max(1, H / 360);
  for (const subtract of [false, true])
    for (const b of shown) {
      if (b.isSubtract !== subtract) continue;
      const p = blockPose(b, t, W, H);
      if (enabled(b, t)) {
        mask.globalCompositeOperation = subtract ? "xor" : "source-over";
        place(mask, p);
        mask.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      const ready = !enabled(b, t) && t >= b.enableTime - BLOCK_READY && t < b.enableTime;
      const shownFor = enabled(b, b.appearTime) ? 1 : Math.min(1, (t - b.appearTime) / BLOCK_READY);
      const alpha = (enabled(b, t) ? 0.9 : ready ? 0.6 : 0.3) * shownFor;
      ctx.strokeStyle = `rgb(${BLOCK_EDGE} / ${alpha})`;
      ctx.setLineDash(subtract ? [ctx.lineWidth * 4, ctx.lineWidth * 3] : []);
      place(ctx, p);
      ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
    }
  ctx.setLineDash([]);
  mask.setTransform(1, 0, 0, 1, 0, 0);
  mask.globalCompositeOperation = "source-in";
  mask.fillStyle = BLOCK_VEIL;
  mask.fillRect(0, 0, W, H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(veil, 0, 0);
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

export function drawScene(
  ctx: CanvasRenderingContext2D,
  art: Art,
  chart: Chart,
  t: number,
  W: number,
  H: number,
  play?: Play,
  textures?: Parameters<typeof drawLine>[6],
) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const unitX = W * UNIT_X;
  const unitY = H * 0.6;
  const k = W / ART_W; // canvas pixels per texture pixel
  const put = (img: HTMLImageElement, x: number, y: number, wide: number) =>
    ctx.drawImage(
      img,
      x - (img.width * k * wide) / 2,
      y - (img.height * k) / 2,
      img.width * k * wide,
      img.height * k,
    );
  const hits: { x: number; y: number; p: number; seed: number; good: boolean }[] = [];
  const hitAt = (line: Line, n: Note, when: number, good = false) => {
    const at = pose(line, when, W, H);
    hits.push({
      x: at.x + at.cos * n.x * unitX,
      y: at.y + at.sin * n.x * unitX,
      p: (t - when) / HIT_LIFE,
      seed: noise(when + n.x),
      good,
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
  const poses = chart.order.map((line) => pose(line, t, W, H));
  chart.order.forEach((line, i) => {
    const { x: lx, y: ly, cos, sin } = poses[i]!;
    const alpha = Math.max(0, Math.min(1, valueAt(segmentAt(line.alpha, t), t)));
    ctx.setTransform(cos, sin, -sin, cos, lx, ly);
    if (alpha > 0) {
      const thickness = (H * LINE_THICKNESS) / 1080;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = lineColor;
      ctx.fillRect(-W * 3, -thickness / 2, W * 6, thickness);
    }
    if (line.drawn) drawLine(ctx, line.drawn, t, W, H, lineColor, textures);
  });
  ctx.globalAlpha = 1;
  chart.order.forEach((line, i) => {
    const { x: lx, y: ly, cos, sin } = poses[i]!;
    const floor = lineFloor(line, t);
    const every = 30 / line.bpm; // holds burst every half beat while held
    const hidden = line.hide?.some((h) => h.s <= t && t < h.e);

    for (const n of line.notes) {
      const since = t - n.sec;
      // a hold bursts while held, a note never hit fades out
      const judged = play?.judged.get(n);
      const good = judged?.judgement === "good";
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
      const fading = play && !n.fake && hit === undefined && since > 0;
      if (
        fading
          ? since > MISSED_LIFE
          : n.type === 3
            ? since >= n.holdSec
            : n.fake
              ? since >= 0
              : hit !== undefined && t >= hit
      )
        continue;
      // a note with a visible time shows from that long before its own only
      const seen = -since > (n.visibleTime ?? Number.POSITIVE_INFINITY) ? 0 : (n.alpha ?? 1);
      ctx.globalAlpha = (fading ? 1 - since / MISSED_LIFE : 1) * seen;
      const wide = n.size ?? 1;
      const noteW = NOTE_W * k * wide;
      const offset = n.yOffset ?? 0;
      // notes below the line are drawn in a frame turned by 180 degrees, so "up" always points away from the line
      const sign = n.above ? 1 : -1;
      const x = sign * n.x * unitX;
      ctx.setTransform(sign * cos, sign * sin, -sign * sin, sign * cos, lx, ly);
      if (n.type === 3) {
        const head = since >= 0 ? 0 : n.fp - floor;
        const tail = (since >= 0 ? -since * n.speed : head) + n.holdSec * n.speed;
        if (head < -0.001 && since < 0) continue; // behind its line: hidden until it comes round
        ctx.globalAlpha *= shown(head);
        const bottom = -(head + offset) * unitY;
        const top = -(tail + offset) * unitY;
        const cap = HOLD_CAP * k;
        const bodyW = (n.multi ? HOLD_BODY_HL_W : NOTE_W) * k * wide;
        ctx.drawImage(
          art[n.multi ? "hold-body-hl" : "hold-body"],
          x - bodyW / 2,
          top,
          bodyW,
          bottom - top,
        );
        ctx.drawImage(art["hold-end"], x - noteW / 2, top - cap, noteW, cap);
        if (since < 0) put(art[n.multi ? "hold-head-hl" : "hold-head"], x, bottom + cap / 2, wide);
        continue;
      }
      const y = (n.fp - floor) * n.speed;
      if (y < -0.001 && !fading) continue;
      ctx.globalAlpha *= shown(y);
      put(art[NOTE_ART[n.type]![n.multi ? 1 : 0]], x, -(y + offset) * unitY, wide);
    }
  });
  ctx.globalAlpha = 1;
  drawBlocks(ctx, chart.blocks, t, W, H);
  for (const hit of hits)
    drawHit(ctx, hit.x, hit.y, hit.p, HIT_SCALE * k, hit.seed, hit.good ? GOOD_TINT : HIT_TINT);
  ctx.globalAlpha = 1;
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
) {
  const px = H / 1080;
  const right = W / px;
  const state = play?.state(t);
  // a part of the HUD a line stands for moves, turns, scales and fades with it, around (x, y)
  const part = (name: UiPart, x: number, y: number, draw: () => void) => {
    const line = chart.lines.findLast((l) => l.drawn?.ui === name);
    if (!line) return draw();
    const at = linePose(line, t);
    const { alpha, sx, sy } = look(line.drawn!, t);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate((at.x - 0.5) * W + x * px, (at.y - 0.5) * H + y * px);
    ctx.transform(at.cos * sx, at.sin * sx, -at.sin * sy, at.cos * sy, 0, 0);
    ctx.translate(-x * px, -y * px);
    draw();
    ctx.restore();
  };
  const combo = state ? state.combo : countUpTo(chart.judged, t, (x) => x);
  const text = (
    str: string,
    x: number,
    y: number,
    size: number,
    align: CanvasTextAlign,
    { family = HUD_FONT, maxWidth }: { family?: string; maxWidth?: number } = {},
  ) => {
    ctx.font = `${size * px}px ${family}`;
    ctx.textAlign = align;
    if (maxWidth) ctx.fillText(str, x * px, y * px, maxWidth * px);
    else ctx.fillText(str, x * px, y * px);
  };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  const progress = W * Math.min(1, Math.max(0, t / duration));
  part("bar", 0, 5.5, () => {
    ctx.fillStyle = "rgb(145 145 145 / 0.88)";
    ctx.fillRect(0, 0, progress, 11 * px);
    ctx.fillStyle = "#fff";
    ctx.fillRect(progress - 2 * px, 0, 2 * px, 11 * px); // the progress bar's tip
  });
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "alphabetic";
  const mods = play?.mods ?? 0;
  part("score", right - 40.5, 79.2, () =>
    text(
      score7(state ? totalOf(state.score, mods) : (1_000_000 * combo) / chart.noteCount),
      right - 40.5,
      79.2,
      60.6,
      "right",
    ),
  );
  // title and level stop short of the center, where the watermark is
  part("name", 48.4, 1043, () => {
    ctx.fillRect(30 * px, 1009 * px, 7 * px, 36 * px); // bar before the title
    text(title, 48.4, 1043, 42.7, "left", { maxWidth: right / 2 - 190 });
  });
  part("level", right - 43.2, 1041, () =>
    text(level, right - 43.2, 1041, 37.75, "right", { maxWidth: right / 2 - 190 }),
  );
  drawCredit(ctx, (right / 2) * px, 1041 * px, 30 * px);
  if (combo >= 3) {
    part("combonumber", right / 2, 80, () => text(String(combo), right / 2, 80, 82, "center"));
    part("combo", right / 2, 117.4, () =>
      text("combo", right / 2, 117.4, 39, "center", { family: "Saira, sans-serif" }),
    );
  }
  if (play && state) drawJudgements(ctx, play, state, t, px, right, text);
  activeMods(mods).forEach(([, id, , , kind], i) => {
    ctx.setTransform(MOD.size * px, 0, 0, MOD.size * px, (MOD.x + i * MOD.step) * px, MOD.y * px);
    ctx.fillStyle = MOD_COLORS[kind]!;
    ctx.beginPath();
    ctx.roundRect(0, 0, 1, 1, 0.15);
    ctx.fill();
    ctx.setTransform(
      (MOD.size * px) / 30,
      0,
      0,
      (MOD.size * px) / 30,
      (MOD.x + i * MOD.step + MOD.size / 10) * px,
      (MOD.y + MOD.size / 10) * px,
    );
    ctx.strokeStyle = "#06202b";
    ctx.lineWidth = 2;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.stroke(modPath(id));
  });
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

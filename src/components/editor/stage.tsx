import { type CSSProperties, type RefObject, useEffect, useRef, useState } from "react";
import { linePose } from "../../player/chart";
import { follow } from "../../player/clock";
import type { Effects } from "../../player/effects";
import {
  type Art,
  BACKGROUND,
  boxOf,
  drawHud,
  drawScene,
  loadArt,
  type Stage as Scene,
} from "../../player/render";
import { ACCENT, fit, useEditor, useEditorT, useFrame } from "./context";
import { useHandles } from "./handles";

/** how close to a line or its number a click picks it, in CSS pixels */
const REACH = 16;

// the chart as the fan chart player draws it: its textures, videos and effects from the project's files
export function Stage({
  scene,
  effects,
  background,
}: {
  scene: RefObject<Scene>;
  effects?: Effects;
  background?: string;
}) {
  const t = useEditorT();
  const { chart, state, session, testing, end, clock } = useEditor();
  const { doc } = state;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [art, setArt] = useState<Art>();
  const active = doc.lines.findIndex((line) => line.id === state.line);
  const handles = useHandles();
  // where each line and its number were drawn, in CSS pixels, for clicks
  const drawn = useRef<
    { x: number; y: number; lx: number; ly: number; cos: number; sin: number }[]
  >([]);

  useEffect(() => {
    void loadArt().then(setArt);
  }, []);

  useFrame((now) => {
    const fitted = fit(canvas.current);
    if (!fitted || !art) return;
    const { ctx, W, H, dpr } = fitted;
    const at = scene.current;
    let [w, h] = [W, H];
    [at.x, at.y] = [0, 0];
    if (chart.aspect) [at.x, at.y, w, h] = boxOf(chart, W, H);
    at.backdrop = effects?.backdrop(W, H, dpr);
    at.effects = effects;
    for (const video of chart.videos ?? []) {
      const element = at.videos.get(video.file);
      if (element) follow(element, now - video.s, clock.playing, clock.rate);
    }
    drawScene(ctx, art, chart, now, w, h, undefined, at);
    if (testing) drawHud(ctx, chart, now, end, w, h, doc.meta.title, doc.meta.level, undefined, at);
    effects?.run(ctx, now, true, at.x, at.y, w, h);
    if (testing) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const size = 11 * dpr;
    const pad = size;
    ctx.font = `500 ${size}px Saira, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const taken: typeof drawn.current = [];
    drawn.current = taken;
    chart.lines.forEach((line, i) => {
      const pose = linePose(line, now);
      const x = at.x + pose.x * w;
      const y = at.y + pose.y * h;
      if (i === active) {
        ctx.setTransform(pose.cos, pose.sin, -pose.sin, pose.cos, x, y);
        ctx.fillStyle = ACCENT;
        ctx.globalAlpha = 0.6;
        // above and below the line, which keeps its own color or image
        ctx.fillRect(-W * 3, -5 * dpr, W * 6, dpr);
        ctx.fillRect(-W * 3, 4 * dpr, W * 6, dpr);
        ctx.globalAlpha = 1;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      // a line off the screen has its number at the edge it went past
      const label = String(i);
      const lw = ctx.measureText(label).width + size;
      const ly = Math.min(H - pad, Math.max(pad, y));
      let lx = Math.min(W - pad, Math.max(pad, x));
      // lines in one place get their numbers side by side
      while (taken.some((p) => Math.abs(p.lx * dpr - lx) < lw && Math.abs(p.ly * dpr - ly) < size))
        lx += lw;
      ctx.fillStyle = i === active ? ACCENT : "rgb(0 0 0 / 0.7)";
      ctx.fillRect(lx - lw / 2, ly - size * 0.75, lw, size * 1.5);
      ctx.fillStyle = i === active ? "#000" : "#fff";
      ctx.fillText(label, lx, ly);
      taken.push({
        x: x / dpr,
        y: y / dpr,
        lx: lx / dpr,
        ly: ly / dpr,
        cos: pose.cos,
        sin: pose.sin,
      });
    });
    handles.draw(ctx, W, H, dpr, now);
  });

  // a number under the pointer wins, else the nearest line
  const pick = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left;
    const py = event.clientY - box.top;
    let best = -1;
    let near = REACH;
    const closest = (distance: (at: (typeof drawn.current)[number]) => number) =>
      drawn.current.forEach((at, i) => {
        if (distance(at) < near) {
          near = distance(at);
          best = i;
        }
      });
    closest((at) => Math.hypot(px - at.lx, py - at.ly));
    if (best < 0) closest((at) => Math.abs((py - at.y) * at.cos - (px - at.x) * at.sin));
    const line = doc.lines[best];
    if (line) session.select([], line.id);
  };

  return (
    <div className="min-[56em]:@container-size grid min-h-0 place-items-center">
      <div
        className="relative aspect-(--aspect) w-[min(100%,60svh*var(--aspect))] overflow-hidden bg-black shadow-2xl min-[56em]:w-[min(100cqw,100cqh*var(--aspect))]"
        style={{ "--aspect": doc.aspect } as CSSProperties}
      >
        {background && !effects && (
          <img
            src={background}
            alt=""
            className="absolute inset-0 size-full scale-105 object-cover blur-[0.625rem] brightness-[var(--brightness,0.3)]"
            style={
              chart.dim === undefined
                ? undefined
                : ({ "--brightness": BACKGROUND } as CSSProperties)
            }
          />
        )}
        <canvas
          ref={canvas}
          className="absolute inset-0 size-full cursor-pointer touch-none"
          aria-label={t.stage}
          tabIndex={-1}
          onPointerDown={(event) => handles.down(event) || pick(event)}
          {...handles.events}
        />
        {handles.blocked && (
          <p
            className="pointer-events-none absolute inset-x-2 bottom-2 bg-glass px-2.5 py-1 text-sm"
            role="status"
          >
            {t.events.inside}
          </p>
        )}
      </div>
    </div>
  );
}

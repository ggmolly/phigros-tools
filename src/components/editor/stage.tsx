import { useEffect, useRef, useState } from "react";
import type { ProjectFile } from "../../editor/projects";
import { linePose } from "../../player/chart";
import { type Art, drawHud, drawScene, loadArt } from "../../player/render";
import { fit, useEditor, useEditorT, useFrame } from "./context";
import { useHandles } from "./handles";

const ACTIVE = "#8fdcff";
/** linePose holds the old value at a jump's exact time: the stage and its handles draw this much (s) later */
const JUST_AFTER = 1e-6;
/** how close to a line or its number a click picks it, in CSS pixels */
const REACH = 16;

/** The chart as the game draws it at the playhead, each line marked with its number. */
export function Stage({ cover }: { cover?: ProjectFile }) {
  const t = useEditorT();
  const { chart, state, session, testing, end } = useEditor();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [art, setArt] = useState<Art>();
  const [background, setBackground] = useState<string>();
  const active = state.doc.lines.findIndex((line) => line.id === state.line);
  const handles = useHandles();
  // where each line and its number were drawn, in CSS pixels, for clicks
  const drawn = useRef<
    { x: number; y: number; lx: number; ly: number; cos: number; sin: number }[]
  >([]);

  useEffect(() => {
    void loadArt().then(setArt);
  }, []);

  useEffect(() => {
    if (!cover) return setBackground(undefined);
    const url = URL.createObjectURL(new Blob([cover.bytes as BlobPart], { type: cover.type }));
    setBackground(url);
    return () => URL.revokeObjectURL(url);
  }, [cover]);

  useFrame((time) => {
    const now = time + JUST_AFTER;
    const fitted = fit(canvas.current);
    if (!fitted || !art) return;
    const { ctx, W, H, dpr } = fitted;
    drawScene(ctx, art, chart, now, W, H);
    if (testing)
      return drawHud(ctx, chart, now, end, W, H, state.doc.meta.title, state.doc.meta.level);
    const size = 11 * dpr;
    const pad = size;
    ctx.font = `500 ${size}px Saira, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const taken: typeof drawn.current = [];
    drawn.current = taken;
    chart.lines.forEach((line, i) => {
      const pose = linePose(line, now);
      const x = pose.x * W;
      const y = pose.y * H;
      if (i === active) {
        ctx.setTransform(pose.cos, pose.sin, -pose.sin, pose.cos, x, y);
        ctx.fillStyle = ACTIVE;
        ctx.globalAlpha = 0.6;
        ctx.fillRect(-W * 3, -1.5 * dpr, W * 6, 3 * dpr);
        ctx.globalAlpha = 1;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      // a line off the screen has its number at the edge it went past
      const label = String(i);
      const w = ctx.measureText(label).width + size;
      const ly = Math.min(H - pad, Math.max(pad, y));
      let lx = Math.min(W - pad, Math.max(pad, x));
      // lines in one place get their numbers side by side
      while (
        taken.some((at) => Math.abs(at.lx * dpr - lx) < w && Math.abs(at.ly * dpr - ly) < size)
      )
        lx += w;
      ctx.fillStyle = i === active ? ACTIVE : "rgb(0 0 0 / 0.7)";
      ctx.fillRect(lx - w / 2, ly - size * 0.75, w, size * 1.5);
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
    const line = state.doc.lines[best];
    if (line) session.select([], line.id);
  };

  return (
    <div className="editor-stage">
      <div className="editor-stage-box">
        {background && <img src={background} alt="" />}
        <canvas
          ref={canvas}
          aria-label={t.stage}
          tabIndex={-1}
          onPointerDown={(event) => handles.down(event) || pick(event)}
          {...handles.events}
        />
        {handles.blocked && (
          <p className="editor-stage-hint" role="status">
            {t.events.inside}
          </p>
        )}
      </div>
    </div>
  );
}

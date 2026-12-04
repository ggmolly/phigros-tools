import { useRef } from "react";
import { ease } from "../../editor/ease";
import { makeEvent, move, moveEdge, remove, valueAt } from "../../editor/edit";
import {
  type Ev,
  type Id,
  type Line,
  newId,
  type Op,
  TRACKS,
  type Track,
} from "../../editor/project";
import { type Mark, secOf, snap, tickOf } from "../../editor/time";
import { type Axis, axis, drawGrid, drawPlayhead } from "./axis";
import { fit, hold, useEditor, useEditorT, useFrame } from "./context";

// CSS pixels: the names' strip, the values' strip, the space inside a column, how far from an event
// edge it is grabbed, how far a click may move
const HEAD = 22;
const FOOT = 20;
const PAD = 6;
const REACH = 12;
const SLOP = 4;
const BAR = "rgb(143 220 255 / 0.22)";
const CURVE = "#8fdcff";
const HELD = "rgb(255 255 255 / 0.4)";
const FONT = "500 11px Saira, sans-serif";
const STRIP = "rgb(0 0 0 / 0.6)";

type Part = "start" | "end" | "body";
type Hit = { e: Ev; part: Part };

const events = (line: Line, track: Track, t0: number, t1: number) =>
  line[track].filter((e) => e.end >= t0 && e.start <= t1);

/** the event under y (CSS pixels): an edge within reach first, then the nearest body */
function hitAt(line: Line, track: Track, a: Axis, marks: Mark[], y: number) {
  const tick = (px: number) => tickOf(marks, a.sec(px));
  const row = (t: number) => a.y(secOf(marks, t));
  let best: (Hit & { d: number }) | undefined;
  for (const e of events(line, track, tick(y + 2 * REACH), tick(y - 2 * REACH))) {
    const top = row(e.end);
    const bottom = row(e.start);
    const inner = Math.min(REACH, (bottom - top) / 3);
    const found: [Part, number][] = [];
    if (bottom - top >= 2 * REACH) {
      if (y >= top - REACH && y <= top + inner) found.push(["end", Math.abs(y - top)]);
      if (y >= bottom - inner && y <= bottom + REACH) found.push(["start", Math.abs(y - bottom)]);
    }
    const out = Math.max(top - y, y - bottom, 0);
    if (out <= REACH) found.push(["body", REACH + out]);
    for (const [part, d] of found) if (!best || d < best.d) best = { e, part, d };
  }
  return best;
}

/** the values a column spans: alpha's own range, else every value in view */
function span(line: Line, track: Track, shown: Ev[], t0: number, t1: number) {
  if (track === "alpha") return [0, 1] as const;
  let lo = Math.min(valueAt(line, track, t0), valueAt(line, track, t1));
  let hi = Math.max(valueAt(line, track, t0), valueAt(line, track, t1));
  for (const e of shown) {
    lo = Math.min(lo, e.from, e.to);
    hi = Math.max(hi, e.from, e.to);
  }
  return hi - lo < 1e-9 ? ([lo - 0.5, hi + 0.5] as const) : ([lo, hi] as const);
}

/** The active line's events against the lane's time, a column per track. */
export function Tracks() {
  const t = useEditorT();
  const { state, session, clock, view, marks, gesture } = useEditor();
  const canvas = useRef<HTMLCanvasElement>(null);
  const line = state.doc.lines.find((l) => l.id === state.line);

  useFrame((now) => {
    const fitted = fit(canvas.current);
    if (!fitted) return;
    const { ctx, W, H, dpr } = fitted;
    ctx.scale(dpr, dpr);
    const w = W / dpr;
    const h = H / dpr;
    ctx.clearRect(0, 0, w, h);
    const a = axis(view, now, h, 1);
    // the grid is dimmed so the events stand out, the playhead is not
    ctx.globalAlpha = 0.3;
    drawGrid(ctx, a, marks, view.divisor, 0, w, 1);
    ctx.globalAlpha = 1;
    drawPlayhead(ctx, a, 0, w, 1);
    if (!line) return;
    const t0 = tickOf(marks, a.from);
    const t1 = tickOf(marks, a.to);
    const tick = tickOf(marks, now);
    const cw = w / TRACKS.length;
    ctx.font = FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    TRACKS.forEach((track, i) => {
      const x0 = i * cw;
      const shown = events(line, track, t0, t1);
      const [lo, hi] = span(line, track, shown, t0, t1);
      const atX = (v: number) => x0 + PAD + ((v - lo) / (hi - lo)) * (cw - 2 * PAD);
      const atY = (at: number) => a.y(secOf(marks, at));
      const held = new Path2D();
      const curve = new Path2D();
      const jumps = new Path2D();
      const picked = new Path2D();
      let value = valueAt(line, track, t0);
      let y = h;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, HEAD, cw, h - HEAD);
      ctx.clip();
      ctx.fillStyle = BAR;
      for (const e of shown) {
        const bottom = atY(e.start);
        const top = atY(e.end);
        held.moveTo(atX(value), y);
        held.lineTo(atX(value), bottom);
        held.lineTo(atX(e.from), bottom);
        curve.moveTo(atX(e.from), bottom);
        if (e.end === e.start) {
          curve.lineTo(atX(e.to), bottom);
          for (const path of state.selection.has(e.id) ? [jumps, picked] : [jumps]) {
            path.moveTo(atX(e.to), bottom - 4);
            path.lineTo(atX(e.to) + 4, bottom);
            path.lineTo(atX(e.to), bottom + 4);
            path.lineTo(atX(e.to) - 4, bottom);
            path.closePath();
          }
        } else {
          ctx.fillRect(x0 + 1, top, cw - 2, Math.max(1, bottom - top));
          // an eased event is cut in steps of about 4 pixels
          const n = e.ease === 1 ? 1 : Math.min(32, Math.ceil((bottom - top) / 4));
          for (let k = 1; k <= n; k++)
            curve.lineTo(
              atX(e.from + (e.to - e.from) * ease(e.ease, k / n)),
              atY(e.start + ((e.end - e.start) * k) / n),
            );
          if (state.selection.has(e.id))
            picked.rect(x0 + 1.5, top, cw - 3, Math.max(1, bottom - top));
        }
        value = e.to;
        y = top;
      }
      held.moveTo(atX(value), y);
      held.lineTo(atX(value), 0);
      ctx.lineWidth = 1;
      ctx.strokeStyle = HELD;
      ctx.stroke(held);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = CURVE;
      ctx.stroke(curve);
      ctx.fillStyle = CURVE;
      ctx.fill(jumps);
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#fff";
      ctx.stroke(picked);
      ctx.restore();

      ctx.fillStyle = STRIP;
      ctx.fillRect(x0, 0, cw, HEAD);
      ctx.fillRect(x0, h - FOOT, cw, FOOT);
      ctx.fillStyle = "#fff";
      // a name wider than its column shrinks to fit it
      const name = t.tracks[track];
      ctx.font = `500 ${Math.min(11, (11 * (cw - 4)) / ctx.measureText(name).width)}px Saira, sans-serif`;
      ctx.fillText(name, x0 + cw / 2, HEAD / 2);
      ctx.font = FONT;
      ctx.fillText(String(+valueAt(line, track, tick).toFixed(3)), x0 + cw / 2, h - FOOT / 2);
      if (i) ctx.fillRect(x0, 0, 1, h);
    });
  });

  const fix = (tick: number, event: PointerEvent | React.PointerEvent) =>
    event.altKey || !view.snapping ? tick : snap(tick, view.divisor);

  // the pointer in the canvas's CSS pixels, with the time axis of this moment
  const where = (event: { clientX: number; clientY: number }) => {
    const box = canvas.current!.getBoundingClientRect();
    const a = axis(view, clock.now(), box.height, 1);
    const y = event.clientY - box.top;
    // x may be a fraction of a pixel outside the canvas at its edges
    const column = Math.floor(((event.clientX - box.left) / box.width) * TRACKS.length);
    return {
      a,
      y,
      track: TRACKS[Math.max(0, Math.min(TRACKS.length - 1, column))]!,
      tick: tickOf(marks, a.sec(y)),
    };
  };

  const down = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const { doc, selection } = session.state;
    if (!line || !event.isPrimary || gesture.abort) return;
    const at = where(event);
    if (at.y < HEAD) return;
    const hit = hitAt(line, at.track, at.a, marks, at.y);
    if (event.button === 1 || (event.button === 2 && event.shiftKey)) {
      if (!hit) return;
      session.commit(remove(doc, [hit.e.id]));
      return session.select([...selection].filter((id) => id !== hit.e.id));
    }
    if (event.button !== 0) return;
    if (hit && event.shiftKey) {
      const ids = new Set(selection);
      if (!ids.delete(hit.e.id)) ids.add(hit.e.id);
      return session.select(ids);
    }
    const y0 = event.clientY;
    let moved = false;
    // runs `ops` for the pointer once it has left the click's slop, the others of the gesture first
    const run = (pointer: PointerEvent, ops: (tick: number) => Op[]) => {
      moved ||= Math.abs(pointer.clientY - y0) >= SLOP;
      if (moved) session.preview(ops(where(pointer).tick));
    };
    const id: Id = hit?.e.id ?? newId();
    if (!hit) {
      const start = fix(at.tick, event);
      let made = false;
      return hold(event, gesture, {
        move: (pointer) =>
          run(pointer, (tick) => {
            const end = fix(tick, pointer);
            made = end !== start;
            return made ? makeEvent(doc, line.id, at.track, start, end, id) : [];
          }),
        end: () => {
          session.commit();
          session.select(made ? [id] : []);
        },
        abort: session.cancel,
      });
    }
    // a selected event moves with its selection, an edge moves alone
    const ids = hit.part === "body" && selection.has(id) ? [...selection] : [id];
    if (!selection.has(id)) session.select(ids);
    const from = hit.part === "end" ? hit.e.end : hit.e.start;
    const origin = at.tick;
    hold(event, gesture, {
      move: (pointer) =>
        run(pointer, (tick) => {
          const to = fix(from + tick - origin, pointer);
          return hit.part === "body" ? move(doc, ids, to - from) : moveEdge(doc, id, hit.part, to);
        }),
      end: () => {
        session.commit();
        // a click on one of several selected events keeps only that one
        if (!moved && selection.has(id)) session.select([id]);
      },
      abort: session.cancel,
    });
  };

  return (
    <div className="editor-lane-part">
      <canvas
        ref={canvas}
        aria-label={t.tracks.label}
        onPointerDown={down}
        onPointerMove={(event) => {
          if (gesture.abort || !line) return;
          const at = where(event);
          const hit = hitAt(line, at.track, at.a, marks, at.y);
          event.currentTarget.style.cursor =
            hit?.part === "body" ? "grab" : hit ? "ns-resize" : "crosshair";
        }}
        onMouseDown={(event) => event.button === 1 && event.preventDefault()}
        onContextMenu={(event) => event.preventDefault()}
      />
    </div>
  );
}

import { useRef } from "react";
import {
  addEffect,
  type Ev,
  type Id,
  LAYERED,
  type Line,
  layerAt,
  type Mark,
  makeEvent,
  move,
  moveEdge,
  newId,
  type Op,
  type Project,
  remove,
  secOf,
  setFields,
  shaders,
  snap,
  TPB,
  type Track,
  textAt,
  tickOf,
} from "../../coo";
import { type Axis, axis, drawGrid, drawPlayhead } from "./axis";
import {
  ACCENT,
  fit,
  hex,
  hold,
  REACH,
  type Tracks as Shown,
  useEditor,
  useEditorT,
  useFrame,
} from "./context";
import { eased } from "./curve";

// CSS pixels: the names' strip, the values' strip, the space inside a column, how far a click may move
const HEAD = 22;
const FOOT = 20;
const PAD = 6;
const SLOP = 4;
const BAR = "rgb(143 220 255 / 0.22)";
const HELD = "rgb(255 255 255 / 0.4)";
const FONT = "500 11px Saira, sans-serif";
const STRIP = "rgb(0 0 0 / 0.6)";

/** the columns of each kind of tracks: a line's tracks, or the chart's effects and videos */
const COLUMNS: Record<Shown, (Track | "effects" | "videos")[]> = {
  motion: LAYERED,
  looks: ["scaleX", "scaleY", "color", "text"],
  effects: ["effects", "videos"],
};

type Column = (typeof COLUMNS)[Shown][number];
type Part = "start" | "end" | "body";
/** what a column shows over time: an event, an effect, or a video from its beat */
type Span = { id: Id; start: number; end: number };
type Hit = { span: Span; part: Part };

/** the spans of a column touching ticks t0 to t1, a line's events only on `layer` */
function spansOf(
  doc: Project,
  line: Line | undefined,
  column: Column,
  layer: number,
  t0 = -Infinity,
  t1 = Infinity,
): Span[] {
  const list: Span[] =
    column === "effects"
      ? doc.effects
      : column === "videos"
        ? doc.videos.map((v) => ({ id: v.id, start: v.beat, end: v.beat }))
        : (line?.[column].filter((e) => (e.layer ?? 0) === layer) ?? []);
  return list.filter((e) => e.end >= t0 && e.start <= t1);
}

/** the span under y (CSS pixels): an edge within reach first, then the nearest body */
function hitAt(spans: Span[], a: Axis, marks: Mark[], y: number) {
  const row = (t: number) => a.y(secOf(marks, t));
  let best: (Hit & { d: number }) | undefined;
  for (const span of spans) {
    const top = row(span.end);
    const bottom = row(span.start);
    const inner = Math.min(REACH, (bottom - top) / 3);
    const found: [Part, number][] = [];
    if (bottom - top >= 2 * REACH) {
      if (y >= top - REACH && y <= top + inner) found.push(["end", Math.abs(y - top)]);
      if (y >= bottom - inner && y <= bottom + REACH) found.push(["start", Math.abs(y - bottom)]);
    }
    const out = Math.max(top - y, y - bottom, 0);
    if (out <= REACH) found.push(["body", REACH + out]);
    for (const [part, d] of found) if (!best || d < best.d) best = { span, part, d };
  }
  return best;
}

/** the values a column spans: alpha's own range, else every value in view */
function span(line: Line, track: Track, layer: number, shown: Ev[], t0: number, t1: number) {
  if (track === "alpha" && layer === 0) return [0, 1] as const;
  let lo = Math.min(layerAt(line, track, layer, t0), layerAt(line, track, layer, t1));
  let hi = Math.max(layerAt(line, track, layer, t0), layerAt(line, track, layer, t1));
  for (const e of shown) {
    lo = Math.min(lo, e.from, e.to);
    hi = Math.max(hi, e.from, e.to);
  }
  return hi - lo < 1e-9 ? ([lo - 0.5, hi + 0.5] as const) : ([lo, hi] as const);
}

export function Tracks() {
  const t = useEditorT();
  const { state, session, clock, view, marks, gesture } = useEditor();
  const canvas = useRef<HTMLCanvasElement>(null);
  const { doc } = state;
  const line = doc.lines.find((l) => l.id === state.line);
  const columns = COLUMNS[view.tracks];
  const layer = view.tracks === "motion" ? view.layer : 0;
  const named = (column: Column) =>
    column === "effects" || column === "videos" ? t.effects[column] : t.tracks[column];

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
    const t0 = tickOf(marks, a.from);
    const t1 = tickOf(marks, a.to);
    const tick = tickOf(marks, now);
    const cw = w / columns.length;
    const atY = (at: number) => a.y(secOf(marks, at));
    ctx.font = FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    columns.forEach((column, i) => {
      const x0 = i * cw;
      const shown = spansOf(doc, line, column, layer, t0, t1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, HEAD, cw, h - HEAD - FOOT);
      ctx.clip();
      let footer = "";
      if (column === "effects" || column === "videos") {
        // effects as bars named by their shader, videos as marks named by their file
        for (const s of shown) {
          const top = atY(s.end);
          const bottom = atY(s.start);
          const picked = state.selection.has(s.id);
          ctx.fillStyle = picked ? ACCENT : BAR;
          ctx.fillRect(x0 + 2, Math.min(top, bottom - 3), cw - 4, Math.max(3, bottom - top));
          ctx.fillStyle = picked ? "#000" : "#fff";
          const label =
            column === "effects"
              ? doc.effects.find((e) => e.id === s.id)!.shader
              : doc.videos.find((v) => v.id === s.id)!.file;
          ctx.fillText(label, x0 + cw / 2, Math.max(top, bottom - 12), cw - 8);
        }
        footer = String(
          column === "effects"
            ? doc.effects.filter((e) => e.start <= tick && tick < e.end).length
            : doc.videos.length,
        );
      } else if (line) {
        const track = column;
        const events = shown as Ev[];
        const held = new Path2D();
        const curve = new Path2D();
        const jumps = new Path2D();
        const picked = new Path2D();
        if (track === "color" || track === "text") {
          // a color as its gradient, a text as its words, at the event's start
          for (const e of events) {
            const top = atY(e.end);
            const bottom = atY(e.start);
            if (track === "color") {
              const fill = ctx.createLinearGradient(0, bottom, 0, top);
              fill.addColorStop(0, hex(e.from));
              fill.addColorStop(1, hex(e.to));
              ctx.fillStyle = fill;
              ctx.fillRect(x0 + PAD, top, cw - 2 * PAD, Math.max(3, bottom - top));
            } else {
              ctx.fillStyle = BAR;
              ctx.fillRect(x0 + 1, top, cw - 2, Math.max(3, bottom - top));
              ctx.fillStyle = "#fff";
              ctx.fillText(String(e.from), x0 + cw / 2, bottom - 8, cw - 8);
            }
            if (state.selection.has(e.id))
              picked.rect(x0 + 1.5, top, cw - 3, Math.max(3, bottom - top));
          }
          footer = track === "text" ? textAt(line, tick) : hex(layerAt(line, track, 0, tick));
        } else {
          const [lo, hi] = span(line, track, layer, events, t0, t1);
          const atX = (v: number) => x0 + PAD + ((v - lo) / (hi - lo)) * (cw - 2 * PAD);
          let value = layerAt(line, track, layer, t0);
          let y = h;
          ctx.fillStyle = BAR;
          for (const e of events) {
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
              const n =
                e.ease === 1 && !e.left && e.right === undefined
                  ? 1
                  : Math.min(32, Math.ceil((bottom - top) / 4));
              for (let k = 1; k <= n; k++)
                curve.lineTo(
                  atX(e.from + (e.to - e.from) * eased(e, k / n)),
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
          footer = String(+layerAt(line, track, layer, tick).toFixed(3));
        }
        ctx.lineWidth = 1;
        ctx.strokeStyle = HELD;
        ctx.stroke(held);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = ACCENT;
        ctx.stroke(curve);
        ctx.fillStyle = ACCENT;
        ctx.fill(jumps);
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#fff";
        ctx.stroke(picked);
      }
      ctx.restore();

      ctx.fillStyle = STRIP;
      ctx.fillRect(x0, 0, cw, HEAD);
      ctx.fillRect(x0, h - FOOT, cw, FOOT);
      ctx.fillStyle = "#fff";
      // a name wider than its column shrinks to fit it
      const name = named(column);
      ctx.font = `500 ${Math.min(11, (11 * (cw - 4)) / ctx.measureText(name).width)}px Saira, sans-serif`;
      ctx.fillText(name, x0 + cw / 2, HEAD / 2);
      ctx.font = FONT;
      ctx.fillText(footer, x0 + cw / 2, h - FOOT / 2, cw - 4);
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
    const at = Math.floor(((event.clientX - box.left) / box.width) * columns.length);
    return {
      a,
      y,
      column: columns[Math.max(0, Math.min(columns.length - 1, at))]!,
      tick: tickOf(marks, a.sec(y)),
    };
  };

  // a new span from `start` to `end`: an event of the column's track, or an effect
  const made = (base: Project, column: Column, start: number, end: number, id: Id): Op[] => {
    if (column === "videos") return [];
    if (column !== "effects")
      return line ? makeEvent(base, line.id, column, layer, start, end, id) : [];
    const effect = addEffect(base, start, end, shaders()[0]!);
    return effect.ops.map((op) => (op.op === "put" ? { ...op, v: { ...op.v, id } } : op));
  };
  // moves an edge of a span, or its body by `by` ticks
  const moved = (
    base: Project,
    column: Column,
    ids: Id[],
    span: Span,
    part: Part,
    to: number,
    by: number,
  ): Op[] => {
    if (column === "videos") return setFields(base, ids, "beat", span.start + by);
    if (column !== "effects")
      return part === "body" ? move(base, ids, by) : moveEdge(base, span.id, part, to);
    const effects = base.effects.filter((e) => ids.includes(e.id));
    if (part === "start") return setFields(base, ids, "start", Math.min(to, span.end));
    if (part === "end") return setFields(base, ids, "end", Math.max(to, span.start));
    return effects.flatMap((e) => [
      ...setFields(base, [e.id], "start", e.start + by),
      ...setFields(base, [e.id], "end", e.end + by),
    ]);
  };

  const down = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const { doc, selection } = session.state;
    if (!event.isPrimary || gesture.abort) return;
    const at = where(event);
    if (at.y < HEAD) return;
    const hit = hitAt(spansOf(doc, line, at.column, layer), at.a, marks, at.y);
    if (event.button === 1 || (event.button === 2 && event.shiftKey)) {
      if (!hit) return;
      session.commit(remove(doc, [hit.span.id]));
      return session.select([...selection].filter((id) => id !== hit.span.id));
    }
    if (event.button !== 0) return;
    if (hit && (event.shiftKey || view.multi)) {
      const ids = new Set(selection);
      if (!ids.delete(hit.span.id)) ids.add(hit.span.id);
      return session.select(ids);
    }
    const y0 = event.clientY;
    let far = false;
    // runs `ops` for the pointer once it has left the click's slop, the others of the gesture first
    const run = (pointer: PointerEvent, ops: (tick: number) => Op[]) => {
      far ||= Math.abs(pointer.clientY - y0) >= SLOP;
      if (far) session.preview(ops(where(pointer).tick));
    };
    if (!hit) {
      if (at.column === "videos" || (!line && at.column !== "effects")) return;
      const id = newId();
      const start = fix(at.tick, event);
      // a click makes a span one beat long (a bar for an effect), a drag one as long as it goes
      const click = at.column === "effects" ? TPB * doc.meta.bar : TPB;
      let end = start + click;
      return hold(event, gesture, {
        move: (pointer) =>
          run(pointer, (tick) => {
            end = fix(tick, pointer);
            return end === start ? [] : made(doc, at.column, start, end, id);
          }),
        end: () => {
          if (far && end === start) return session.cancel();
          if (!far) session.commit(made(doc, at.column, start, end, id));
          else session.commit();
          session.select([id]);
        },
        abort: session.cancel,
      });
    }
    const { span: picked, part } = hit;
    const id = picked.id;
    // a selected span moves with its selection, an edge moves alone
    const ids = part === "body" && selection.has(id) ? [...selection] : [id];
    if (!selection.has(id)) session.select(ids);
    const from = part === "end" ? picked.end : picked.start;
    const origin = at.tick;
    hold(event, gesture, {
      move: (pointer) =>
        run(pointer, (tick) => {
          const to = fix(from + tick - origin, pointer);
          return moved(doc, at.column, ids, picked, part, to, to - from);
        }),
      end: () => {
        session.commit();
        // a click on one of several selected spans keeps only that one
        if (!far && selection.has(id)) session.select([id]);
      },
      abort: session.cancel,
    });
  };

  return (
    <div className="relative min-h-0 bg-glass">
      <canvas
        ref={canvas}
        className="absolute inset-0 size-full touch-none"
        aria-label={view.tracks === "effects" ? t.effects.label : t.tracks.label}
        onPointerDown={down}
        onPointerMove={(event) => {
          if (gesture.abort) return;
          const at = where(event);
          const hit = hitAt(spansOf(session.state.doc, line, at.column, layer), at.a, marks, at.y);
          event.currentTarget.style.cursor =
            hit?.part === "body" ? "grab" : hit ? "ns-resize" : "crosshair";
        }}
        onMouseDown={(event) => event.button === 1 && event.preventDefault()}
        onContextMenu={(event) => event.preventDefault()}
      />
    </div>
  );
}

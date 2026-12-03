import { useEffect, useRef, useState } from "react";
import { PEAKS_PER_SECOND } from "../../editor/audio";
import { endOf, move, notesIn, placeNote, remove, setHold } from "../../editor/edit";
import { type Id, type Line, type Note, newId, type Project, TPB } from "../../editor/project";
import { secOf, snap, tickOf } from "../../editor/time";
import {
  ART_W,
  type Art,
  HOLD_BODY_HL_W,
  HOLD_CAP,
  loadArt,
  NOTE_W,
  UNIT_X,
} from "../../player/render";
import { type Axis, axis, drawGrid } from "./axis";
import { fit, hold, type Tool, useEditor, useEditorT, useFrame } from "./context";

/** new and moved notes land on multiples of X_STEP line units */
export const X_STEP = 0.5;
/** the lane shows x from -SPAN to SPAN line units, the playfield's edges a bit inside */
const SPAN = 10.5;
const EDGE = 0.5 / UNIT_X;
/** how far from a note the pointer still reaches it, in CSS pixels */
const REACH = 12;
/** how far the pointer goes before a press on empty space draws a box, in CSS pixels */
const DRAG = 4;
const UNDER = 0.45;
const GHOST = 0.2;
const PREVIEW = 0.5;
const WAVE = "rgb(255 255 255 / 0.14)";
const SELECTED = "#8fdcff";
export const TOOLS: Tool[] = ["select", "tap", "drag", "hold", "flick"];
const TYPE = { tap: 1, drag: 2, hold: 3, flick: 4 } as const;
const SPRITE = { 1: "tap", 2: "drag", 4: "flick" } as const;

type At = Pick<Note, "type" | "beat" | "x" | "above" | "hold">;
type Scale = { cx: number; ux: number; k: number };
/** a pointer on the lane: device pixels, chart time and line units, and whether it ignores the grids */
type Point = { px: number; py: number; sec: number; x: number; free: boolean };
type Gesture =
  | { kind: "place"; doc: Project; line: Id; id: Id; type: Note["type"]; beat: number; x: number }
  | { kind: "move"; doc: Project; ids: Id[]; note: Note; sec: number; x: number; moved: boolean }
  | { kind: "end"; doc: Project; note: Note }
  | { kind: "box"; sec: number; x: number; kept: Id[]; shift: boolean; moved: boolean };

/** device pixels per line unit and per texture pixel, the lane being W wide */
const scale = (W: number): Scale => {
  const ux = W / (2 * SPAN);
  return { cx: W / 2, ux, k: ux / (UNIT_X * ART_W) };
};

/** calls `each` for the notes of a line between two ticks, holds started up to `longest` before included */
function visible(
  notes: Note[],
  from: number,
  to: number,
  longest: number,
  each: (n: Note) => void,
) {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid]!.beat < from - longest) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < notes.length && notes[i]!.beat <= to; i++)
    if (endOf(notes[i]!) >= from) each(notes[i]!);
}

/** the loudest peaks of the time each row covers, across the lane from its middle */
function drawWave(
  ctx: CanvasRenderingContext2D,
  a: Axis,
  peaks: Int8Array,
  lead: number,
  cx: number,
  H: number,
  dpr: number,
) {
  ctx.fillStyle = WAVE;
  const row = Math.max(1, Math.round(dpr));
  const last = peaks.length / 2;
  for (let y = 0; y < H; y += row) {
    const p0 = Math.max(0, Math.floor((a.sec(y + row) + lead) * PEAKS_PER_SECOND));
    const p1 = Math.min(last, Math.max(p0 + 1, Math.floor((a.sec(y) + lead) * PEAKS_PER_SECOND)));
    let min = 0;
    let max = 0;
    for (let p = p0; p < p1; p++) {
      min = Math.min(min, peaks[2 * p]!);
      max = Math.max(max, peaks[2 * p + 1]!);
    }
    if (max > min) ctx.fillRect(cx + (min / 127) * cx, y, ((max - min) / 127) * cx, row);
  }
}

/** a note with the game's art, its head at y, a hold's end cap at top */
function drawNote(
  ctx: CanvasRenderingContext2D,
  art: Art,
  n: At,
  x: number,
  y: number,
  top: number,
  k: number,
  multi: boolean,
) {
  const put = (img: HTMLImageElement, cy: number) =>
    ctx.drawImage(
      img,
      x - (img.width * k) / 2,
      cy - (img.height * k) / 2,
      img.width * k,
      img.height * k,
    );
  if (n.type !== 3) return put(art[multi ? (`${SPRITE[n.type]}-hl` as const) : SPRITE[n.type]], y);
  const cap = HOLD_CAP * k;
  const body = (multi ? HOLD_BODY_HL_W : NOTE_W) * k;
  ctx.drawImage(
    art[multi ? "hold-body-hl" : "hold-body"],
    x - body / 2,
    top + cap,
    body,
    y - top - cap,
  );
  ctx.drawImage(art["hold-end"], x - (NOTE_W * k) / 2, top, NOTE_W * k, cap);
  put(art[multi ? "hold-head-hl" : "hold-head"], y + cap / 2);
}

/** The active line's notes against time, going up past the playhead, and the tools that edit them. */
export function Lane() {
  const t = useEditorT();
  const { view, setView, marks, state, session, clock, song, gesture: held } = useEditor();
  const canvas = useRef<HTMLCanvasElement>(null);
  const gesture = useRef<Gesture>(undefined);
  const hover = useRef<{ px: number; py: number; free: boolean }>(undefined);
  const [art, setArt] = useState<Art>();
  const [ghosts, setGhosts] = useState(false);
  const { doc, selection } = state;
  const line = doc.lines.find((l) => l.id === state.line);
  // notes sharing their tick with another are highlighted, as the game does
  const count = new Map<number, number>();
  const longest = new Map<Line, number>();
  for (const l of doc.lines) {
    let most = 0;
    for (const n of l.notes) {
      count.set(n.beat, (count.get(n.beat) ?? 0) + 1);
      most = Math.max(most, n.hold);
    }
    longest.set(l, most);
  }

  useEffect(() => {
    void loadArt().then(setArt);
  }, []);

  const tickAt = (sec: number, free: boolean) =>
    Math.max(0, free ? tickOf(marks, sec) : snap(tickOf(marks, sec), view.divisor));
  const xAt = (x: number, free: boolean) =>
    free ? Math.round(x * 100) / 100 : Math.round(x / X_STEP) * X_STEP;
  // a note's centre, head and top (a hold's end cap) in device pixels
  const shape = (n: At, a: Axis, s: Scale) => {
    const y = a.y(secOf(marks, n.beat));
    return {
      x: s.cx + n.x * s.ux,
      y,
      top: n.type === 3 ? a.y(secOf(marks, n.beat + n.hold)) - HOLD_CAP * s.k : y,
    };
  };

  /** the new note a tool makes at a point */
  const made = (p: Point, g?: Extract<Gesture, { kind: "place" }>): At => {
    const beat = tickAt(p.sec, p.free);
    if (g?.type === 3) {
      const hold = beat > g.beat ? beat - g.beat : TPB / view.divisor;
      return { type: 3, beat: g.beat, x: g.x, above: view.above, hold };
    }
    const type = g?.type ?? TYPE[view.tool as keyof typeof TYPE];
    return {
      type,
      beat,
      x: xAt(p.x, p.free),
      above: view.above,
      hold: type === 3 ? TPB / view.divisor : 0,
    };
  };

  useFrame((now) => {
    const fitted = fit(canvas.current);
    if (!fitted) return;
    const { ctx, W, H, dpr } = fitted;
    const a = axis(view, now, H, dpr);
    const s = scale(W);
    ctx.clearRect(0, 0, W, H);
    if (song?.peaks) drawWave(ctx, a, song.peaks, doc.offset, s.cx, H, dpr);
    drawGrid(ctx, a, marks, view.divisor, 0, W, dpr);
    ctx.fillStyle = "rgb(255 255 255 / 0.12)";
    ctx.fillRect(s.cx - dpr / 2, 0, dpr, H);
    ctx.fillStyle = "rgb(255 255 255 / 0.35)";
    for (const side of [-1, 1]) ctx.fillRect(s.cx + side * EDGE * s.ux - dpr / 2, 0, dpr, H);
    if (!art) return;
    // sprites reach past their tick
    const from = tickOf(marks, a.sec(H + 40 * dpr));
    const to = tickOf(marks, a.sec(-40 * dpr));
    const draw = (l: Line, alpha: number, active: boolean) =>
      visible(l.notes, from, to, longest.get(l) ?? 0, (n) => {
        const { x, y, top } = shape(n, a, s);
        ctx.globalAlpha = alpha * (n.above ? 1 : UNDER);
        drawNote(ctx, art, n, x, y, top, s.k, count.get(n.beat)! > 1);
        if (!active || !selection.has(n.id)) return;
        ctx.globalAlpha = 1;
        ctx.strokeStyle = SELECTED;
        ctx.lineWidth = 2 * dpr;
        const w = NOTE_W * s.k + 6 * dpr;
        ctx.strokeRect(x - w / 2, top - 5 * dpr, w, y - top + 10 * dpr);
      });
    if (ghosts) for (const l of doc.lines) if (l !== line) draw(l, GHOST, false);
    if (line) draw(line, 1, true);
    const g = gesture.current;
    const h = hover.current;
    if (h && !g && line && view.tool !== "select") {
      const n = made({ ...h, sec: a.sec(h.py), x: (h.px - s.cx) / s.ux });
      const { x, y, top } = shape(n, a, s);
      ctx.globalAlpha = PREVIEW;
      drawNote(ctx, art, n, x, y, top, s.k, false);
    }
    if (h && g?.kind === "box" && g.moved) {
      const x0 = s.cx + g.x * s.ux;
      const y0 = a.y(g.sec);
      ctx.globalAlpha = 0.15;
      ctx.fillStyle = SELECTED;
      ctx.fillRect(x0, y0, h.px - x0, h.py - y0);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = SELECTED;
      ctx.lineWidth = dpr;
      ctx.strokeRect(x0, y0, h.px - x0, h.py - y0);
    }
    ctx.globalAlpha = 1;
  });

  const locate = (event: { clientX: number; clientY: number; altKey: boolean }) => {
    const c = canvas.current!;
    const dpr = window.devicePixelRatio || 1;
    const box = c.getBoundingClientRect();
    const a = axis(view, clock.now(), c.height, dpr);
    const s = scale(c.width);
    const px = (event.clientX - box.left) * dpr;
    const py = (event.clientY - box.top) * dpr;
    return {
      a,
      s,
      dpr,
      p: { px, py, sec: a.sec(py), x: (px - s.cx) / s.ux, free: event.altKey || !view.snapping },
    };
  };

  /** the note of the active line under a point, and whether it's a hold's end */
  const pick = ({ a, s, dpr, p }: ReturnType<typeof locate>) => {
    let best: { n: Note; end: boolean } | undefined;
    if (!line) return best;
    const reach = REACH * dpr;
    let near = Infinity;
    const from = tickOf(marks, a.sec(p.py + reach));
    const to = tickOf(marks, a.sec(p.py - reach));
    visible(line.notes, from, to, longest.get(line) ?? 0, (n) => {
      const { x, y, top } = shape(n, a, s);
      const dx = Math.abs(p.px - x) - (NOTE_W * s.k) / 2;
      const dy = p.py > y ? p.py - y : p.py < top ? top - p.py : 0;
      if (dx > reach || dy > reach || dy + Math.max(0, dx) >= near) return;
      near = dy + Math.max(0, dx);
      best = { n, end: n.type === 3 && p.py < (top + y) / 2 };
    });
    return best;
  };

  const update = ({ s, a, dpr, p }: ReturnType<typeof locate>) => {
    hover.current = { px: p.px, py: p.py, free: p.free };
    const g = gesture.current;
    if (!g) return;
    const far = (from: { sec: number; x: number }) =>
      Math.hypot(p.px - s.cx - from.x * s.ux, p.py - a.y(from.sec)) > DRAG * dpr;
    if (g.kind === "place") session.preview(placeNote(g.doc, g.line, { ...made(p, g), id: g.id }));
    else if (g.kind === "end")
      session.preview(setHold(g.doc, g.note.id, tickAt(p.sec, p.free) - g.note.beat));
    else if (g.kind === "move") {
      g.moved ||= far(g);
      if (!g.moved) return;
      const beat = tickAt(secOf(marks, g.note.beat) + p.sec - g.sec, p.free);
      const dx = xAt(g.note.x + p.x - g.x, p.free) - g.note.x;
      session.preview(move(g.doc, g.ids, beat - g.note.beat, dx));
    } else if (line) {
      g.moved ||= far(g);
      if (!g.moved) return;
      const [t0, t1] = [g.sec, p.sec].sort((m, n) => m - n).map((sec) => tickOf(marks, sec));
      const [x0, x1] = [g.x, p.x].sort((m, n) => m - n);
      const boxed = notesIn(line, t0!, t1!, x0!, x1!);
      session.select(g.shift ? new Set([...g.kept, ...boxed]) : boxed);
    }
  };

  const abort = () => {
    const g = gesture.current;
    gesture.current = undefined;
    if (g?.kind === "box") session.select(g.kept);
    else if (g) session.cancel();
  };

  const end = (event: PointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    update(locate(event));
    gesture.current = undefined;
    // a click on a note of a bigger selection selects it alone
    if (g.kind === "move" && !g.moved) session.select([g.note.id]);
    else if (g.kind !== "box") session.commit();
    else if (!g.moved && !g.shift) session.select([]);
  };

  const down = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!line || gesture.current) return;
    const at = locate(event);
    const { p } = at;
    const hit = pick(at);
    const doc = session.state.doc;
    const sel = session.state.selection;
    const kept = [...sel];
    if (event.button === 1 || (event.button === 2 && event.shiftKey)) {
      event.preventDefault();
      if (!hit) return;
      session.commit(remove(doc, [hit.n.id]));
      session.select(kept.filter((id) => id !== hit.n.id));
      return;
    }
    if (event.button !== 0) return;
    if (view.tool === "select" && hit && event.shiftKey) {
      session.select(
        sel.has(hit.n.id) ? kept.filter((id) => id !== hit.n.id) : [...kept, hit.n.id],
      );
      return;
    }
    if (view.tool !== "select") {
      const { type, beat, x } = made(p);
      gesture.current = { kind: "place", doc, line: line.id, id: newId(), type, beat, x };
    } else if (!hit)
      gesture.current = {
        kind: "box",
        sec: p.sec,
        x: p.x,
        kept,
        shift: event.shiftKey,
        moved: false,
      };
    else {
      const ids = sel.has(hit.n.id) ? kept : [hit.n.id];
      session.select(ids);
      gesture.current = hit.end
        ? { kind: "end", doc, note: hit.n }
        : {
            kind: "move",
            doc,
            ids,
            note: hit.n,
            sec: p.sec,
            x: p.x,
            moved: false,
          };
    }
    // moves go through onPointerMove, which sees the latest view
    hold(event, held, { end, abort });
    update(at);
  };

  const cursor = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (view.tool !== "select" || gesture.current) return;
    const hit = pick(locate(event));
    event.currentTarget.style.cursor = !hit ? "" : hit.end ? "ns-resize" : "move";
  };

  return (
    <>
      <div className="editor-lane-tools">
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset's default styling would need a reset. */}
        <div className="seg" role="group" aria-label={t.lane.tools}>
          {TOOLS.map((tool, i) => (
            <button
              key={tool}
              type="button"
              className="seg-option"
              aria-pressed={view.tool === tool}
              title={t.lane.key(t.lane[tool], String(i + 1))}
              onClick={() => setView({ tool })}
            >
              {t.lane[tool]}
            </button>
          ))}
        </div>
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset's default styling would need a reset. */}
        <div className="seg" role="group" aria-label={t.lane.side}>
          {[true, false].map((above) => (
            <button
              key={String(above)}
              type="button"
              className="seg-option"
              aria-pressed={view.above === above}
              title={t.lane.key(t.lane.side, "Q")}
              onClick={() => setView({ above })}
            >
              {above ? t.lane.above : t.lane.below}
            </button>
          ))}
        </div>
        <div className="seg">
          <button
            type="button"
            className="seg-option"
            aria-pressed={ghosts}
            onClick={() => setGhosts(!ghosts)}
          >
            {t.lane.ghosts}
          </button>
        </div>
      </div>
      <div className="editor-lane-part">
        <canvas
          ref={canvas}
          aria-label={t.lane.label}
          style={{ cursor: view.tool === "select" ? "default" : "crosshair" }}
          onPointerDown={down}
          onPointerMove={(event) => {
            cursor(event);
            update(locate(event));
          }}
          onPointerUp={(event) => {
            if (event.pointerType !== "mouse") hover.current = undefined;
          }}
          onPointerLeave={() => {
            if (!gesture.current) hover.current = undefined;
          }}
          onContextMenu={(event) => event.preventDefault()}
        />
      </div>
    </>
  );
}

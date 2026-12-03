import { type PointerEvent, useRef, useState } from "react";
import { editableAt, setValueAt, valueAt } from "../../editor/edit";
import { tickOf } from "../../editor/time";
import { linePose } from "../../player/chart";
import { hold, useEditor } from "./context";

const ACTIVE = "#8fdcff";
/** CSS pixels: from the line's position to its rotate handle, and how close a pointer grabs a handle */
const ARM = 64;
const GRAB = 14;
const to = (v: number, places: number) => Math.round(v * 10 ** places) / 10 ** places;

type Grab = { kind: "move" | "rotate"; ok: boolean };

/**
 * The active line's two handles on the stage: the position drags x and y, the other turns the line, both at the
 * playhead through setValueAt. A handle inside an event is unavailable; `blocked` is true while one is pointed at.
 * The pointer acts on the pose last drawn, at the time `draw` was given.
 */
export function useHandles() {
  const { state, chart, session, marks, playing, testing, gesture } = useEditor();
  const [blocked, setBlocked] = useState(false);
  const drawn = useRef(0);
  const index = state.doc.lines.findIndex((line) => line.id === state.line);
  const line = state.doc.lines[index];

  // the handles in CSS pixels of a w by h stage at chart time `now`, none while the line is moving by itself
  const place = (w: number, h: number, now: number) => {
    if (!line || playing || testing) return;
    const pose = linePose(chart.lines[index]!, now);
    const x = pose.x * w;
    const y = pose.y * h;
    const tick = tickOf(marks, now);
    return {
      tick,
      x,
      y,
      turn: { x: x + pose.cos * ARM, y: y + pose.sin * ARM },
      moves: editableAt(line, "x", tick) && editableAt(line, "y", tick),
      turns: editableAt(line, "rotate", tick),
    };
  };

  const grab = (event: PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left;
    const py = event.clientY - box.top;
    const at = place(box.width, box.height, drawn.current);
    if (!at) return;
    const near = (p: { x: number; y: number }) => Math.hypot(px - p.x, py - p.y) <= GRAB;
    const found: Grab | undefined = near(at)
      ? { kind: "move", ok: at.moves }
      : near(at.turn)
        ? { kind: "rotate", ok: at.turns }
        : undefined;
    return found && { ...found, at, box };
  };

  /** starts a drag when the pointer is on a handle, true when it took the pointer */
  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    const found = grab(event);
    if (!found || !line || !event.isPrimary || event.button !== 0) return false;
    if (!found.ok) {
      setBlocked(true);
      return true;
    }
    const { doc } = session.state;
    const { tick, x, y } = found.at;
    const { box } = found;
    // the pointer relative to the line's position, kept through the drag
    const dx = event.clientX - box.left - x;
    const dy = event.clientY - box.top - y;
    const start = valueAt(line, "rotate", tick);
    const angle = (p: { clientX: number; clientY: number }) =>
      Math.atan2(p.clientY - box.top - y, p.clientX - box.left - x);
    let last = angle(event);
    let turned = 0;
    hold(event, gesture, {
      move:
        found.kind === "move"
          ? (p) =>
              session.preview(
                setValueAt(doc, line.id, tick, {
                  x: to((p.clientX - box.left - dx) / box.width, 4),
                  y: to(1 - (p.clientY - box.top - dy) / box.height, 4),
                }),
              )
          : // the turn follows the pointer's angle around the line's position, across full turns
            (p) => {
              const now = angle(p);
              turned += Math.atan2(Math.sin(now - last), Math.cos(now - last));
              last = now;
              session.preview(
                setValueAt(doc, line.id, tick, { rotate: to(start - (turned * 180) / Math.PI, 2) }),
              );
            },
      end: () => session.commit(),
      abort: session.cancel,
    });
    return true;
  };

  return {
    blocked,
    down,
    /** the pointer events of the stage's canvas besides the down */
    events: {
      onPointerMove: (event: PointerEvent<HTMLCanvasElement>) => {
        if (gesture.abort) return;
        const found = grab(event);
        setBlocked(!!found && !found.ok);
        event.currentTarget.style.cursor = found ? (found.ok ? "grab" : "not-allowed") : "";
      },
      onPointerLeave: () => setBlocked(false),
    },
    /** draws the handles in the stage's device pixels, after everything else, at chart time `now` */
    draw(ctx: CanvasRenderingContext2D, W: number, H: number, dpr: number, now: number) {
      drawn.current = now;
      const at = place(W / dpr, H / dpr, now);
      if (!at) return;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.strokeStyle = "#fff";
      ctx.fillStyle = ACTIVE;
      ctx.lineWidth = 2;
      ctx.globalAlpha = at.moves ? 1 : 0.4;
      ctx.beginPath();
      ctx.arc(at.x, at.y, 13, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.globalAlpha = at.turns ? 1 : 0.4;
      ctx.beginPath();
      ctx.arc(at.turn.x, at.turn.y, 6, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    },
  };
}

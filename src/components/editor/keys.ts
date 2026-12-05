import { type RefObject, useEffect } from "react";
import {
  clone,
  copy,
  flipSide,
  mirror,
  move,
  paste,
  readClip,
  remove,
  selectAll,
} from "../../editor/edit";
import { type Project, TPB } from "../../editor/project";
import type { Session } from "../../editor/session";
import { type Mark, snap, tickOf } from "../../editor/time";
import { type Editor, inDialog, typing, type View } from "./context";
import { TOOLS, X_STEP } from "./lane";

const ZOOM = { min: 40, max: 2000, step: 1.1 };

type Live = {
  s: Session;
  doc: Project;
  marks: Mark[];
  start: number;
  end: number;
  view: View;
  readOnly: boolean;
  test?: number;
};

// the keys, the wheel and the clipboard of the workspace, the handlers read `live`
export function useKeys(
  root: RefObject<HTMLDivElement | null>,
  live: RefObject<Live>,
  act: Pick<Editor, "clock" | "gesture" | "play" | "seek" | "tap" | "setView"> & {
    step: (by: number, size?: number) => void;
    divide: (by: number) => void;
    startTest: () => void;
    leave: (at: number) => void;
  },
) {
  const { clock, gesture, play, seek, tap, setView, step, divide, startTest, leave } = act;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the handlers read `live`, set once.
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (typing(event.target) || live.current.readOnly || inDialog(event.target)) return;
      const from = live.current.test;
      if (from !== undefined) {
        if (event.key === "Escape" || event.key === "Enter") {
          event.preventDefault();
          leave(event.key === "Escape" ? from : clock.now());
        }
        return;
      }
      // a drag previews from the document it started on: an edit under it would be undone by its next move
      if (gesture.abort && event.key !== "Escape") return;
      // Tab moves the focus as usual once a control has it
      if (event.key === "Tab" && event.target !== document.body) return;
      const ctrl = event.ctrlKey || event.metaKey;
      const { s, doc, start, end } = live.current;
      const lines = doc.lines;
      const at = lines.findIndex((line) => line.id === s.state.line);
      const key =
        (event.altKey ? "Alt+" : "") +
        (event.key.length === 1 ? event.key.toLowerCase() : event.key);
      const next = (by: number) =>
        lines.length && s.select([], lines[(at + by + lines.length) % lines.length]!.id);
      const ids = s.state.selection;
      const beat = TPB / live.current.view.divisor;
      const erase = () => {
        s.commit(remove(doc, ids));
        s.select([]);
      };
      const run = new Map<string, () => void>(
        ctrl
          ? [
              ["z", () => (event.shiftKey ? s.redo() : s.undo())],
              ["y", s.redo],
              ["a", () => s.state.line && s.select(selectAll(doc, s.state.line))],
              [
                "d",
                () => {
                  const made = clone(doc, ids, beat);
                  s.commit(made.ops);
                  s.select(made.ids);
                },
              ],
            ]
          : [
              [" ", () => play(!clock.playing)],
              ["ArrowUp", () => step(clock.playing ? 4 : 1)],
              ["ArrowDown", () => step(clock.playing ? -4 : -1)],
              ["PageUp", () => step(1, TPB * doc.meta.bar)],
              ["PageDown", () => step(-1, TPB * doc.meta.bar)],
              ["Home", () => seek(start, true)],
              ["End", () => seek(end, true)],
              ["[", () => divide(-1)],
              ["]", () => divide(1)],
              ["Tab", () => next(event.shiftKey ? -1 : 1)],
              ["p", startTest],
              ["t", () => tap(event.timeStamp)],
              ...TOOLS.map((tool, i): [string, () => void] => [
                String(i + 1),
                () => setView({ tool }),
              ]),
              ["q", () => setView({ above: !live.current.view.above })],
              ["f", () => s.commit(flipSide(doc, ids))],
              ["m", () => s.commit(mirror(doc, ids))],
              ["Delete", erase],
              ["Backspace", erase],
              ["Escape", () => (gesture.abort ? gesture.abort() : s.select([]))],
              ["Alt+ArrowUp", () => s.commit(move(doc, ids, beat))],
              ["Alt+ArrowDown", () => s.commit(move(doc, ids, -beat))],
              ["Alt+ArrowRight", () => s.commit(move(doc, ids, 0, X_STEP))],
              ["Alt+ArrowLeft", () => s.commit(move(doc, ids, 0, -X_STEP))],
            ],
      );
      const action = run.get(key);
      if (!action) return;
      event.preventDefault();
      action();
    };
    // the panels scroll as pages do, the rest of the editor moves through the song
    const wheel = (event: WheelEvent) => {
      if ((event.target as Element).closest(".editor-panels")) return;
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        const zoom = live.current.view.zoom * ZOOM.step ** -Math.sign(event.deltaY);
        setView({ zoom: Math.min(ZOOM.max, Math.max(ZOOM.min, zoom)) });
      } else if (event.deltaY) step((clock.playing ? -4 : -1) * Math.sign(event.deltaY));
    };
    // the selection goes through the system clipboard as JSON text, so it crosses windows
    // the chart only changes outside a test play, a drag and the reading of the other end's project
    const frozen = () =>
      live.current.readOnly || live.current.test !== undefined || gesture.abort !== undefined;
    const copying = (event: ClipboardEvent) => {
      const { doc, selection } = live.current.s.state;
      if (typing(event.target) || !selection.size || !window.getSelection()?.isCollapsed) return;
      event.preventDefault();
      event.clipboardData!.setData("text/plain", JSON.stringify(copy(doc, selection)));
      if (event.type !== "cut" || frozen()) return;
      live.current.s.commit(remove(doc, selection));
      live.current.s.select([]);
    };
    const pasting = (event: ClipboardEvent) => {
      const { s, marks, view } = live.current;
      const { doc, line } = s.state;
      if (typing(event.target) || frozen() || !line) return;
      const clip = readClip(event.clipboardData!.getData("text/plain"));
      if (!clip) return;
      event.preventDefault();
      const made = paste(doc, clip, snap(tickOf(marks, clock.now()), view.divisor), line);
      s.commit(made.ops);
      s.select(made.ids);
    };
    const el = root.current!;
    window.addEventListener("keydown", keys);
    window.addEventListener("copy", copying);
    window.addEventListener("cut", copying);
    window.addEventListener("paste", pasting);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", keys);
      window.removeEventListener("copy", copying);
      window.removeEventListener("cut", copying);
      window.removeEventListener("paste", pasting);
      el.removeEventListener("wheel", wheel);
    };
  }, []);
}

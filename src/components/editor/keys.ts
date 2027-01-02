import { type RefObject, useEffect } from "react";
import { copy, paste, readClip, remove, snap, tickOf } from "../../coo";
import { pressed } from "../../keys";
import type { Command, Live } from "./commands";
import { type Editor, inDialog, typing } from "./context";

const ZOOM = { min: 40, max: 2000, step: 1.1 };
/** the commands that end a gesture held from the keyboard (a hold placed with R) */
const ENDS = new Set(["placeTap", "placeDrag", "placeFlick", "placeHold"]);

export const zoomed = (zoom: number, by: number) =>
  Math.min(ZOOM.max, Math.max(ZOOM.min, zoom * by));

// the keys, the wheel and the clipboard of the workspace, the handlers read `live`
export function useKeys(
  root: RefObject<HTMLDivElement | null>,
  live: RefObject<Live>,
  list: Command[],
  act: Pick<Editor, "clock" | "gesture" | "setView"> & {
    step: (by: number, size?: number) => void;
    leave: (at: number) => void;
  },
) {
  const { clock, gesture, setView, step, leave } = act;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the handlers read `live`, set once.
  useEffect(() => {
    const byKey = new Map(list.flatMap((c) => c.keys.map((k) => [k, c] as const)));
    const keys = (event: KeyboardEvent) => {
      // a control that took the key (a menu opening with an arrow) keeps it
      if (event.defaultPrevented) return;
      if (typing(event.target) || live.current.readOnly || inDialog(event.target)) return;
      const from = live.current.test;
      if (from !== undefined) {
        if (event.key === "Escape" || event.key === "Enter") {
          event.preventDefault();
          leave(event.key === "Escape" ? from : clock.now());
        }
        return;
      }
      // Tab moves the focus as usual once a control has it
      if (event.code === "Tab" && event.target !== document.body) return;
      const command = byKey.get(pressed(event));
      // a drag previews from the document it started on: an edit under it would be undone by its next move
      if (gesture.abort && command?.id !== "escape") {
        if (command && gesture.finish && ENDS.has(command.id)) {
          event.preventDefault();
          gesture.finish();
        }
        return;
      }
      if (!command || (command.when && !command.when())) return;
      event.preventDefault();
      command.run(event.timeStamp);
    };
    // the panels scroll as pages do, the rest of the editor moves through the song
    const wheel = (event: WheelEvent) => {
      if (inDialog(event.target) || (event.target as Element).closest("[data-scrolls]")) return;
      event.preventDefault();
      if (event.ctrlKey || event.metaKey)
        setView({
          zoom: zoomed(live.current.view.zoom, ZOOM.step ** -Math.sign(event.deltaY)),
        });
      else if (event.deltaY) step((clock.playing ? -4 : -1) * Math.sign(event.deltaY));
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
      const clip = readClip(doc, event.clipboardData!.getData("text/plain"));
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

// two fingers on the lane: their spread zooms it, their middle moving up or down moves through the song. a finger's
// gesture under way is taken back when the second one comes
export function usePinch(
  el: RefObject<HTMLElement | null>,
  live: RefObject<Live>,
  act: Pick<Editor, "clock" | "gesture" | "setView" | "seek">,
) {
  const { clock, gesture, setView, seek } = act;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the handlers read `live`, set once.
  useEffect(() => {
    const fingers = new Map<number, { x: number; y: number }>();
    let from: { spread: number; y: number; zoom: number; at: number } | undefined;
    const now = () => {
      const [a, b] = [...fingers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      return { spread: Math.hypot(a.x - b.x, a.y - b.y), y: (a.y + b.y) / 2 };
    };
    const down = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (fingers.size !== 2) return;
      event.stopPropagation();
      gesture.abort?.();
      from = { ...now(), zoom: live.current.view.zoom, at: clock.now() };
    };
    const moved = (event: PointerEvent) => {
      if (!fingers.has(event.pointerId)) return;
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (!from || fingers.size !== 2) return;
      const at = now();
      const zoom = zoomed(from.zoom, at.spread / Math.max(1, from.spread));
      setView({ zoom });
      seek(from.at + (at.y - from.y) / zoom);
    };
    const up = (event: PointerEvent) => {
      fingers.delete(event.pointerId);
      if (fingers.size < 2) from = undefined;
    };
    const area = el.current!;
    area.addEventListener("pointerdown", down, { capture: true });
    window.addEventListener("pointermove", moved);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      area.removeEventListener("pointerdown", down, { capture: true });
      window.removeEventListener("pointermove", moved);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);
}

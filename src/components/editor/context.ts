import {
  createContext,
  createElement,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import type { EditorMessages } from "../../editor/messages/en";
import type { ProjectFile } from "../../editor/projects";
import type { Session, State } from "../../editor/session";
import type { Mark } from "../../editor/time";
import type { Issue } from "../../editor/verify";
import { useLocale } from "../../i18n";
import type { Chart, RawChart } from "../../player/chart";
import type { Clock } from "../../player/clock";

// a language without its file yet reads English
const FILES = import.meta.glob<EditorMessages>("../../editor/messages/*.ts", { import: "default" });
const Text = createContext<EditorMessages | undefined>(undefined);

/** Renders its children once the editor's messages for the page's language are loaded. */
export function EditorText({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const [messages, setMessages] = useState<EditorMessages>();
  useEffect(() => {
    const file = (name: string) => FILES[`../../editor/messages/${name}.ts`];
    void (file(locale.toLowerCase()) ?? file("en")!)().then(setMessages);
  }, [locale]);
  return messages ? createElement(Text.Provider, { value: messages }, children) : null;
}

export const useEditorT = () => useContext(Text)!;

export type Tool = "select" | "tap" | "drag" | "hold" | "flick";

/** How the lane is looked at and what a click on it makes. */
export type View = {
  /** lane CSS pixels per second of chart time */
  zoom: number;
  /** the beat is cut in this many: 1, 2, 3, 4, 6, 8, 12 or 16 */
  divisor: number;
  tool: Tool;
  /** new notes go above the line, else under it */
  above: boolean;
  /** new and moved notes land on the divisor's grid */
  snapping: boolean;
};

/** What the editor's parts share: one per open project. */
export type Editor = {
  session: Session;
  /** session.state, as last rendered */
  state: State;
  /** tempo(state.doc.bpm) */
  marks: Mark[];
  /** bake(state.doc), the official chart the game and the `.phc` get */
  raw: RawChart;
  /** parseChart(raw): the lines in the order of state.doc.lines */
  chart: Chart;
  /** what the checks found in the document, a render behind while a gesture previews */
  issues: Issue[];

  /** the song's time; seek and play through `seek` and `play`, which a paired game hears too */
  clock: Clock;
  /** the stored audio with its peaks, none for a silent project */
  song?: ProjectFile;
  /** the chart times the playhead can reach: the song's start and its end (or the last note's) */
  start: number;
  end: number;
  playing: boolean;
  play: (on: boolean) => void;
  /** moves the playhead to chart time t (eased when `glide` and paused), the hits jumped over silent */
  seek: (t: number, glide?: boolean) => void;
  /** every frame, each is called with the chart time drawn (see useFrame) */
  frames: Set<(t: number) => void>;
  /** a test play runs: the stage fills the editor with the game's HUD and the keys edit nothing */
  testing: boolean;

  view: View;
  setView: (change: Partial<View>) => void;
  /** how the pointer's running gesture is taken back, by Escape too (see `hold`) */
  gesture: { abort?: () => void };
  /** the taps (ms) of the run for BPM, each the DOM time of a tap */
  taps: number[];
  /** adds a tap at `at` ms (a run goes on unless it was 2 s ago), none starts over */
  tap: (at?: number) => void;
};

export const EditorContext = createContext<Editor | undefined>(undefined);
export const useEditor = () => useContext(EditorContext)!;

/** Runs `draw` in the editor's one animation frame loop, with the chart time of that frame. */
export function useFrame(draw: (t: number) => void) {
  const { frames } = useEditor();
  useEffect(() => {
    frames.add(draw);
    return () => {
      frames.delete(draw);
    };
  }, [frames, draw]);
}

/**
 * Keeps the pointer of `event` on its element until it is let go: `move` follows it, then `end` runs, or `abort` when
 * the element loses it or Escape takes the gesture back (`gesture.abort`).
 */
export function hold(
  event: React.PointerEvent<HTMLElement>,
  gesture: Editor["gesture"],
  on: { move?: (e: PointerEvent) => void; end: (e: PointerEvent) => void; abort: () => void },
) {
  const el = event.currentTarget;
  const id = event.pointerId;
  const move = (e: PointerEvent) => e.pointerId === id && on.move?.(e);
  const up = (e: PointerEvent) => e.pointerId === id && done(() => on.end(e));
  const lost = () => done(on.abort);
  const done = (then: () => void) => {
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", up);
    el.removeEventListener("lostpointercapture", lost);
    gesture.abort = undefined;
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
    then();
  };
  el.setPointerCapture(id);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("lostpointercapture", lost);
  gesture.abort = lost;
}

/** Whether keys go to a field being typed in rather than to the editor. */
export const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** Whether the event comes from an open dialog or popover, whose keys are its own. */
export const inDialog = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest("dialog[open], :popover-open");

/** A canvas sized to its box in device pixels, its transform reset. */
export function fit(canvas: HTMLCanvasElement | null) {
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const W = Math.round(canvas.clientWidth * dpr);
  const H = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return { ctx, W, H, dpr };
}

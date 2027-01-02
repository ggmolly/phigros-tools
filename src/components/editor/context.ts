import {
  createContext,
  createElement,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import type { Issue, Mark, Note, RawChart, Session, State } from "../../coo";
import type { EditorMessages } from "../../editor/messages/en";
import type { ProjectFile } from "../../editor/projects";
import type { Files } from "../../fancharts";
import { useLocale } from "../../i18n";
import type { Chart } from "../../player/chart";
import type { Clock } from "../../player/clock";
import { Loading } from "../primitives";
import type { Command } from "./commands";

const FILES = import.meta.glob<EditorMessages>("../../editor/messages/*.ts", { import: "default" });
const Text = createContext<EditorMessages | undefined>(undefined);

export function EditorText({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const [messages, setMessages] = useState<EditorMessages>();
  useEffect(() => {
    void FILES[`../../editor/messages/${locale.toLowerCase()}.ts`]().then(setMessages);
  }, [locale]);
  return messages
    ? createElement(Text.Provider, { value: messages }, children)
    : createElement(Loading, { className: "mx-auto my-16 block!" });
}

export const useEditorT = () => useContext(Text)!;

/** what is active or selected, everywhere in the editor */
export const ACCENT = "#8fdcff";
/** how far from a note, an event or a handle the pointer still reaches it, in CSS pixels */
export const REACH = 12;

export type Tool = "select" | "tap" | "drag" | "hold" | "flick";
/** the event tracks shown: those of motion (by layer), the looks of the line, or the chart's effects and videos */
export type Tracks = "motion" | "looks" | "effects";

export type View = {
  /** lane CSS pixels per second of chart time */
  zoom: number;
  /** the beat is cut in this many, one of DIVISORS */
  divisor: number;
  /** new and moved notes land on multiples of this many line units, one of X_GRIDS */
  xGrid: number;
  tool: Tool;
  above: boolean;
  snapping: boolean;
  /** a tap adds to the selection, as Shift does */
  multi: boolean;
  tracks: Tracks;
  /** the layer of the motion tracks edited */
  layer: number;
  /** the other lines' notes shown faintly on the lane */
  ghosts: boolean;
  metronome: boolean;
  hitSounds: boolean;
};

export type Editor = {
  session: Session;
  /** session.state, as last rendered */
  state: State;
  /** tempo(state.doc.bpm) */
  marks: Mark[];
  /** bake(state.doc) once per frame at most, the official chart the game and the `.phc` get */
  raw: RawChart;
  /** parseChart(raw): the lines in the order of state.doc.lines */
  chart: Chart;
  /** what the checks found in the document, a render behind while a gesture previews */
  issues: Issue[];
  /** the project's files by kind, as the chart player takes them */
  files: Files;

  /** the song's time; seek and play through `seek` and `play`, which a paired game hears too */
  clock: Clock;
  song?: ProjectFile;
  cover?: ProjectFile;
  /** the chart times the playhead can reach: the song's start and its end (or the last note's) */
  start: number;
  end: number;
  playing: boolean;
  play: (on: boolean) => void;
  /** moves the playhead to chart time t (eased when `glide` and paused), the hits jumped over silent */
  seek: (t: number, glide?: boolean) => void;
  frames: Set<(t: number) => void>;
  /** a test play runs: the stage fills the editor with the game's HUD and the keys edit nothing */
  testing: boolean;

  view: View;
  setView: (change: Partial<View>) => void;
  /** how the pointer's running gesture is taken back, by Escape too (see `hold`), or ended by a key */
  gesture: { abort?: () => void; finish?: () => void };
  /** the lane places a note of a type where the pointer is, false when it isn't over the lane */
  lane: { place?: (type: Note["type"]) => boolean };
  /** every command, by the keys, the palette, the tooltips and the touch toolbar */
  commands: Command[];
  /** tap times of the current BPM run, in ms of the song */
  taps: number[];
  /** adds a tap at `at` ms (a run goes on unless it was 2 s ago), none starts over */
  tap: (at?: number) => void;
};

export const EditorContext = createContext<Editor | undefined>(undefined);
export const useEditor = () => useContext(EditorContext)!;

export function useFrame(draw: (t: number) => void) {
  const { frames } = useEditor();
  useEffect(() => {
    frames.add(draw);
    return () => {
      frames.delete(draw);
    };
  }, [frames, draw]);
}

// captures the pointer until it is let go: `move` follows it, then `end` runs, or `abort`
// when the capture is lost or Escape calls `gesture.abort`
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

export const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input:not([type=checkbox]), textarea, select"));

export const inDialog = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest("dialog[open], :popover-open");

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

/** a color 0xRRGGBB as #rrggbb, and back */
export const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
export const colourOf = (text: string) => Number.parseInt(text.slice(1), 16);

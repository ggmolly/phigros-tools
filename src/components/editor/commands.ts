import type { RefObject } from "react";
import {
  clone,
  DIVISORS,
  fill,
  flipSide,
  type Mark,
  mirror,
  move,
  type Note,
  type Project,
  quantize,
  remove,
  type Session,
  selectAll,
  selectType,
  TPB,
  twin,
} from "../../coo";
import type { EditorMessages } from "../../editor/messages/en";
import type { Editor, Tool, View } from "./context";

/** what the commands read when they run, kept current by each render */
export type Live = {
  s: Session;
  doc: Project;
  marks: Mark[];
  start: number;
  end: number;
  view: View;
  readOnly: boolean;
  test?: number;
};

export type CommandId = keyof EditorMessages["commands"];

/**
 * a command: its keys by `event.code` (so a layout moves no key) with their modifiers as `Ctrl+Shift+Alt+Code`,
 * what it does (`at` is the DOM time it was asked), and when it can
 */
export type Command = {
  id: CommandId;
  keys: string[];
  run: (at: number) => void;
  when?: () => boolean;
  /** shown in the touch toolbar */
  touch?: true;
};

export const TOOLS: Tool[] = ["select", "tap", "drag", "hold", "flick"];

type Act = Pick<Editor, "clock" | "gesture" | "lane" | "play" | "seek" | "tap" | "setView"> & {
  live: RefObject<Live>;
  step: (by: number, size?: number) => void;
  divide: (by: number) => void;
  startTest: () => void;
  palette: () => void;
};

export function commands(act: Act): Command[] {
  const { live, clock, gesture, lane, play, seek, tap, setView, step, divide } = act;
  const s = () => live.current.s;
  const doc = () => s().state.doc;
  const ids = () => s().state.selection;
  const view = () => live.current.view;
  const beat = () => TPB / view().divisor;
  const commit = (ops: Parameters<Session["commit"]>[0]) => s().commit(ops);
  const any = () => ids().size > 0;
  // the selected notes, in time
  const notes = () =>
    doc()
      .lines.flatMap((l) => l.notes.filter((n) => ids().has(n.id)))
      .sort((a, b) => a.beat - b.beat);
  const line = () => s().state.line;
  const toggle = (k: "above" | "snapping" | "multi" | "ghosts" | "metronome" | "hitSounds") => () =>
    setView({ [k]: !view()[k] });
  const place = (type: Note["type"]) => () => lane.place?.(type);
  const select = (type: Note["type"]) => () => {
    const l = line();
    if (l) s().select(selectType(doc(), l, type));
  };
  const erase = () => {
    commit(remove(doc(), ids()));
    s().select([]);
  };
  const next = (by: number) => () => {
    const { lines } = doc();
    const at = lines.findIndex((l) => l.id === line());
    if (lines.length) s().select([], lines[(at + by + lines.length) % lines.length]!.id);
  };
  const divisor = (d: number) => () => setView({ divisor: d });

  return [
    { id: "palette", keys: ["Ctrl+KeyK"], run: act.palette },
    { id: "play", keys: ["Space"], run: () => play(!clock.playing) },
    { id: "test", keys: ["KeyP"], run: act.startTest },
    { id: "later", keys: ["ArrowUp"], run: () => step(clock.playing ? 4 : 1) },
    { id: "earlier", keys: ["ArrowDown"], run: () => step(clock.playing ? -4 : -1) },
    { id: "nextBar", keys: ["PageUp"], run: () => step(1, TPB * doc().meta.bar) },
    { id: "previousBar", keys: ["PageDown"], run: () => step(-1, TPB * doc().meta.bar) },
    { id: "toStart", keys: ["Home"], run: () => seek(live.current.start, true) },
    { id: "toEnd", keys: ["End"], run: () => seek(live.current.end, true) },
    { id: "coarser", keys: ["BracketLeft"], run: () => divide(-1) },
    { id: "finer", keys: ["BracketRight"], run: () => divide(1) },
    { id: "divisor3", keys: ["Shift+Digit3"], run: divisor(3) },
    { id: "divisor4", keys: ["Shift+Digit4"], run: divisor(4) },
    { id: "divisor8", keys: ["Shift+Digit8"], run: divisor(8) },
    { id: "divisor16", keys: ["Shift+Digit6"], run: divisor(16) },
    { id: "nextLine", keys: ["Tab"], run: next(1) },
    { id: "previousLine", keys: ["Shift+Tab"], run: next(-1) },
    ...TOOLS.map(
      (tool, i): Command => ({
        id: tool,
        keys: [`Digit${i + 1}`],
        run: () => setView({ tool }),
      }),
    ),
    { id: "placeTap", keys: ["KeyQ"], run: place(1), when: () => !!line() },
    { id: "placeDrag", keys: ["KeyW"], run: place(2), when: () => !!line() },
    { id: "placeFlick", keys: ["KeyE"], run: place(4), when: () => !!line() },
    { id: "placeHold", keys: ["KeyR"], run: place(3), when: () => !!line() },
    { id: "side", keys: ["KeyS"], run: toggle("above") },
    { id: "snapping", keys: ["KeyX"], run: toggle("snapping"), touch: true },
    { id: "multi", keys: [], run: toggle("multi"), touch: true },
    { id: "ghosts", keys: ["KeyO"], run: toggle("ghosts") },
    { id: "metronome", keys: [], run: toggle("metronome") },
    { id: "hitSounds", keys: [], run: toggle("hitSounds") },
    { id: "tapTempo", keys: ["KeyT"], run: tap },
    {
      id: "undo",
      keys: ["Ctrl+KeyZ"],
      run: () => s().undo(),
      when: () => s().state.canUndo,
      touch: true,
    },
    {
      id: "redo",
      keys: ["Ctrl+Shift+KeyZ", "Ctrl+KeyY"],
      run: () => s().redo(),
      when: () => s().state.canRedo,
      touch: true,
    },
    {
      id: "selectAll",
      keys: ["Ctrl+KeyA"],
      run: () => line() && s().select(selectAll(doc(), line()!)),
      when: () => !!line(),
    },
    { id: "selectTaps", keys: [], run: select(1), when: () => !!line() },
    { id: "selectDrags", keys: [], run: select(2), when: () => !!line() },
    { id: "selectHolds", keys: [], run: select(3), when: () => !!line() },
    { id: "selectFlicks", keys: [], run: select(4), when: () => !!line() },
    {
      id: "escape",
      keys: ["Escape"],
      run: () => (gesture.abort ? gesture.abort() : s().select([])),
    },
    { id: "delete", keys: ["Delete", "Backspace"], run: erase, when: any, touch: true },
    {
      id: "duplicate",
      keys: ["Ctrl+KeyD"],
      run: () => {
        const made = clone(doc(), ids(), beat());
        commit(made.ops);
        s().select(made.ids);
      },
      when: any,
      touch: true,
    },
    {
      id: "mirror",
      keys: ["KeyM"],
      run: () => commit(mirror(doc(), ids())),
      when: any,
      touch: true,
    },
    {
      id: "flip",
      keys: ["KeyF"],
      run: () => commit(flipSide(doc(), ids())),
      when: any,
      touch: true,
    },
    {
      id: "twin",
      keys: ["KeyB"],
      run: () => {
        const made = twin(doc(), ids());
        commit(made.ops);
        s().select([...ids(), ...made.ids]);
      },
      when: () => notes().length > 0,
      touch: true,
    },
    {
      id: "quantize",
      keys: ["KeyG"],
      run: () => commit(quantize(doc(), ids(), view().divisor)),
      when: any,
    },
    {
      id: "fill",
      keys: ["KeyI"],
      run: () => {
        const [a, b] = notes();
        const made = fill(doc(), a!.id, b!.id, view().divisor, a!.type, 1);
        commit(made.ops);
        s().select(made.ids);
      },
      when: () => notes().length === 2,
    },
    {
      id: "later1",
      keys: ["Alt+ArrowUp"],
      run: () => commit(move(doc(), ids(), beat())),
      when: any,
    },
    {
      id: "earlier1",
      keys: ["Alt+ArrowDown"],
      run: () => commit(move(doc(), ids(), -beat())),
      when: any,
    },
    {
      id: "right",
      keys: ["Alt+ArrowRight"],
      run: () => commit(move(doc(), ids(), 0, view().xGrid)),
      when: any,
    },
    {
      id: "left",
      keys: ["Alt+ArrowLeft"],
      run: () => commit(move(doc(), ids(), 0, -view().xGrid)),
      when: any,
    },
  ];
}

/** the next divisor of DIVISORS, `by` steps away and kept inside */
export const nextDivisor = (divisor: number, by: number) =>
  DIVISORS[Math.min(DIVISORS.length - 1, Math.max(0, DIVISORS.indexOf(divisor) + by))]!;

/** an event's keys as a command names them */
export const pressed = (event: KeyboardEvent) =>
  (event.ctrlKey || event.metaKey ? "Ctrl+" : "") +
  (event.shiftKey ? "Shift+" : "") +
  (event.altKey ? "Alt+" : "") +
  event.code;

const NAMES: Record<string, string> = {
  Space: "Space",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  BracketLeft: "[",
  BracketRight: "]",
  PageUp: "PgUp",
  PageDown: "PgDn",
  Escape: "Esc",
  Delete: "Del",
  Backspace: "⌫",
};
// the key a code stands for on this keyboard's layout, where the browser tells it, asked once
let layout: Map<string, string> | undefined;
let asked = false;
type Keyboard = { getLayoutMap(): Promise<Map<string, string>> };

/** a control's name with the first key of its command, as its tooltip */
export const titled = (label: string, command?: Command) =>
  command?.keys[0] ? `${label} (${keyName(command.keys[0])})` : label;

/** keys as a person reads them: Ctrl+Z, ⌘Z on a Mac, A on an AZERTY keyboard for KeyQ */
export function keyName(keys: string) {
  if (!asked) {
    asked = true;
    (navigator as Navigator & { keyboard?: Keyboard }).keyboard
      ?.getLayoutMap()
      .then((map) => {
        layout = map;
      })
      .catch(() => undefined);
  }
  const mac = /Mac|iPhone|iPad/.test(navigator.userAgent);
  const parts = keys.split("+");
  const code = parts.pop()!;
  const key = layout?.get(code)?.toUpperCase() ?? NAMES[code] ?? code.replace(/^(Key|Digit)/, "");
  return [...parts.map((p) => (p === "Ctrl" && mac ? "⌘" : p)), key].join(mac ? "" : "+");
}

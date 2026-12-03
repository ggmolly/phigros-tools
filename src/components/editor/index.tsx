import { Link, useRouter } from "@tanstack/react-router";
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { bake } from "../../editor/bake";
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
import { apply, type Project, TPB } from "../../editor/project";
import {
  emptyProject,
  loadFile,
  loadProject,
  loadRow,
  type ProjectFile,
  saveProject,
} from "../../editor/projects";
import { type Session, session } from "../../editor/session";
import { secOf, snap, tempo, tickOf } from "../../editor/time";
import { verify } from "../../editor/verify";
import { type Link as EditorLink, type Host, link, type Side } from "../../editor-link";
import { parseChart } from "../../player/chart";
import { Clock, passed, stepped } from "../../player/clock";
import { HitSounds } from "../../player/hit-sounds";
import { useSave } from "../../save-context";
import {
  EditorContext,
  EditorText,
  inDialog,
  type Editor as Shared,
  typing,
  useEditorT,
  type View,
} from "./context";
import { Export } from "./export";
import { duplicate, storeAudio } from "./files";
import { Lane, TOOLS, X_STEP } from "./lane";
import { Overview } from "./overview";
import { linkedTo, Pair, Questions, useLink } from "./pair";
import { Panels } from "./panels";
import { Stage } from "./stage";
import { Tracks } from "./tracks";

const DIVISORS = [1, 2, 3, 4, 6, 8, 12, 16];
const RATES = [0.25, 0.5, 0.75, 1];
const SAVE_DELAY = 1000;
/** hit sounds and the metronome are scheduled this far ahead of the frame, in seconds of audio */
const AHEAD = 0.1;
const GLIDE_MS = 120;
const ZOOM = { min: 40, max: 2000, step: 1.1 };
/** taps further apart than this, in ms, start a new run */
const TAP_GAP = 2000;

/** m:ss.mmm, signed */
function clockTime(seconds: number) {
  const ms = Math.round(Math.abs(seconds) * 1000);
  const m = Math.floor(ms / 60000);
  const s = ((ms % 60000) / 1000).toFixed(3).padStart(6, "0");
  return `${seconds < 0 ? "-" : ""}${m}:${s}`;
}

/** The editor of one project of this browser, or why it can't be opened. */
export function Editor({ id }: { id: string }) {
  return (
    <EditorText>
      <Shell id={id} />
    </EditorText>
  );
}

/** The open project as it is saved: its last committed document and the link's marks, written together. */
type Held = { s: Session; doc: Project; n: number; dirty: boolean; edited: number };
type Files = { song?: ProjectFile; cover?: ProjectFile };
type Open = Files & { s: Session; id: string; ready: boolean };

/** saves the open project a second after the first change not saved, or right away on flush */
function saver(held: () => Held | undefined) {
  let timer = 0;
  const flush = () => {
    if (!timer) return;
    window.clearTimeout(timer);
    timer = 0;
    const h = held();
    if (h) void saveProject(h.doc, h);
  };
  return {
    later() {
      timer ||= window.setTimeout(flush, SAVE_DELAY);
    },
    flush,
  };
}

const read = (id: string) =>
  Promise.all([loadProject(id), loadRow(id), loadFile(id, "audio"), loadFile(id, "cover")]);

/**
 * What stays while projects open and close: the clock, the link with the game and the open project, which the link
 * reads and changes through its `Host`.
 */
function Shell({ id }: { id: string }) {
  const t = useEditorT();
  const router = useRouter();
  const { credentials, storageReady } = useSave();
  const profile = credentials.find((c) => c.signer);
  // a window can play the game's end in development, to pair two windows
  const [as] = useState<Side>(() =>
    import.meta.env.DEV && new URLSearchParams(location.search).get("as") === "game"
      ? "game"
      : "window",
  );
  const [clock] = useState(() => new Clock());
  const [open, setOpen] = useState<Open | "missing">();
  const held = useRef<Held>(undefined);
  const linked = useRef<EditorLink>(undefined);
  const [current, setLink] = useState<EditorLink>();
  const [save] = useState(() => saver(() => held.current));

  // a session over `doc` whose steps are saved and sent; files none keeps the open ones if the song is the same
  const start = (doc: Project, marks: Omit<Held, "s" | "doc">, files?: Files) => {
    save.flush();
    // a step of a project no longer open (a song decoding while another opened) is dropped
    const s = session(doc, (ops) => {
      if (held.current !== h) return;
      h.doc = s.state.doc;
      h.edited = Date.now();
      linked.current?.commit(ops);
      save.later();
    });
    s.select([], doc.lines[0]?.id);
    const h: Held = { ...marks, s, doc };
    held.current = h;
    setOpen((was) => {
      const kept: Partial<Open> = typeof was === "object" && was.id === doc.id ? was : {};
      return {
        song: kept.song?.hash === doc.meta.audio?.hash ? kept.song : undefined,
        cover: kept.cover,
        ...files,
        s,
        id: doc.id,
        ready: doc.bpm.length > 0,
      };
    });
  };

  const [host] = useState<Host>(() => ({
    project: () => held.current,
    mark(n, dirty) {
      Object.assign(held.current!, { n, dirty });
      save.later();
    },
    remote(ops) {
      const h = held.current!;
      h.doc = apply(h.doc, ops).doc;
      h.edited = Date.now();
      h.s.remote(ops);
      save.later();
    },
    load(doc) {
      start(doc, { ...held.current!, edited: Date.now() });
      save.later();
    },
    async open(id) {
      const [doc, row, song, cover] = await read(id);
      start(doc ?? emptyProject(id), doc ? marksOf(row) : { n: 0, dirty: false, edited: 0 }, {
        song,
        cover,
      });
      if (!doc) await saveProject(emptyProject(id), { n: 0, dirty: false });
      void router.navigate({ to: "/editor/$id", params: { id }, search: true });
    },
    async fork() {
      const { doc } = held.current!;
      await duplicate(doc, t.list.copyOf(doc.meta.title || t.list.untitled));
    },
    async readAudio(hash) {
      const file = await loadFile(held.current!.doc.id, "audio");
      return file?.hash === hash ? (file.bytes as Uint8Array<ArrayBuffer>) : undefined;
    },
    async saveAudio(bytes, audio) {
      const { id } = held.current!.doc;
      const song = await storeAudio(id, new Blob([bytes as BlobPart], { type: audio.type }));
      if (typeof song !== "string")
        setOpen((was) => (typeof was === "object" && was.id === id ? { ...was, song } : was));
    },
    clock,
  }));

  // biome-ignore lint/correctness/useExhaustiveDependencies: a project opens when the address names another one.
  useEffect(() => {
    if (held.current?.doc.id === id) return;
    let shown = true;
    void read(id).then(([doc, row, song, cover]) => {
      if (!shown) return;
      if (!doc) {
        save.flush();
        held.current = undefined;
        return setOpen("missing");
      }
      start(doc, marksOf(row), { song, cover });
      linked.current?.opened();
    });
    return () => {
      shown = false;
    };
  }, [id]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: one link per profile, the host and the side never change.
  useEffect(() => {
    if (!storageReady) return;
    const l = link(profile?.signer, host, as);
    linked.current = l;
    setLink(l);
    return () => {
      l.close();
      linked.current = undefined;
    };
  }, [storageReady, profile?.playerId]);

  useEffect(() => {
    const hidden = () => document.visibilityState === "hidden" && save.flush();
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      save.flush();
      clock.load();
    };
  }, [save, clock]);

  if (open === "missing")
    return (
      <section className="panel editor-missing">
        <h1 className="panel-title">{t.missing.title}</h1>
        <p className="meta">{t.missing.body}</p>
        <Link to="/editor" className="btn">
          {t.missing.back}
        </Link>
      </section>
    );
  if (!open || !current) return null;
  return (
    <>
      {as === "window" && <Questions link={current} />}
      {open.ready ? (
        <Workspace
          key={open.id}
          {...open}
          setFiles={(files) =>
            setOpen((was) =>
              typeof was === "object" && was.id === open.id ? { ...was, ...files } : was,
            )
          }
          clock={clock}
          link={current}
          as={as}
          signedIn={!!profile}
        />
      ) : (
        <section className="panel editor-missing" role="status">
          <p className="meta">{t.pair.arriving}</p>
        </section>
      )}
    </>
  );
}

const marksOf = (row?: { n?: number; dirty?: boolean; edited?: number }) => ({
  n: row?.n ?? 0,
  dirty: row?.dirty ?? true,
  edited: row?.edited ?? 0,
});

function Workspace({
  s,
  song,
  cover,
  setFiles,
  clock,
  link,
  as,
  signedIn,
}: Open & {
  setFiles: (files: Files) => void;
  clock: Clock;
  link: EditorLink;
  as: Side;
  signedIn: boolean;
}) {
  const t = useEditorT();
  const state = useSyncExternalStore(s.subscribe, () => s.state);
  const { doc } = state;
  const linkState = useLink(link);
  const { hears, following } = linkedTo(linkState, as);
  const { playing, rate } = linkState.transport;
  const readOnly = linkState.sync === "receiving";
  const [sounds] = useState(() => new HitSounds());
  const [frames] = useState(() => new Set<(t: number) => void>());
  const [gesture] = useState<Shared["gesture"]>({});
  const [view, setView] = useState<View>({
    zoom: 320,
    divisor: 4,
    tool: "select",
    above: true,
    snapping: true,
  });
  const [metronome, setMetronome] = useState(false);
  const [hitSounds, setHitSounds] = useState(true);
  // the time a test play started from while it runs, and the taps (ms) of the run for BPM
  const [test, setTest] = useState<number>();
  const [taps, setTaps] = useState<number[]>([]);
  const marks = useMemo(() => tempo(doc.bpm), [doc.bpm]);
  const raw = useMemo(() => bake(doc), [doc]);
  const chart = useMemo(() => parseChart(raw), [raw]);
  const checked = useDeferredValue(doc);
  const issues = useMemo(() => verify(checked, song?.duration), [checked, song]);
  const start = Math.min(0, -doc.offset);
  const end = Math.max(chart.duration, (song?.duration ?? 60) - doc.offset);
  const root = useRef<HTMLDivElement>(null);
  const elapsed = useRef<HTMLSpanElement>(null);
  const beat = useRef<HTMLSpanElement>(null);
  // what the frame loop and the keys read, kept current by each render
  const live = useRef({
    s,
    doc,
    marks,
    chart,
    start,
    end,
    view,
    metronome,
    t,
    test,
    link,
    readOnly,
    following,
  });
  // the hits and beats are scheduled up to `ahead`; a glide eases a paused seek to its end
  const loop = useRef<{
    ahead: number;
    glide?: { from: number; to: number; at: number };
    /** the last frame's time while playing */
    last?: number;
  }>({ ahead: 0 });

  useEffect(() => {
    live.current = {
      s,
      doc,
      marks,
      chart,
      start,
      end,
      view,
      metronome: metronome && test === undefined && hears,
      t,
      test,
      link,
      readOnly,
      following,
    };
    clock.lead = doc.offset;
  });

  // every move of the playhead goes through the link, which tells a paired game
  const seek = (to: number, glide = false) => {
    const { start, end, link, following } = live.current;
    if (following) return;
    const at = Math.min(end, Math.max(start, to));
    const from = clock.now();
    link.transport({ at });
    loop.current.glide =
      glide && !clock.playing ? { from, to: at, at: performance.now() } : undefined;
    loop.current.ahead = at;
  };

  const play = (on: boolean, at?: number, test?: boolean) => {
    const { start, end, link, following } = live.current;
    if (following) return;
    sounds.start();
    const glide = loop.current.glide;
    loop.current.glide = undefined;
    const from = at ?? glide?.to ?? (on && clock.now() >= end ? start : undefined);
    if (from !== undefined) loop.current.ahead = from;
    // only the game's own test play is one the other end follows
    link.transport({ playing: on, at: from, ...(as === "game" && test !== undefined && { test }) });
  };

  // a test play runs the chart from the playhead, hits sounding, and ends back at `at`
  const startTest = () => {
    const { start, end, following } = live.current;
    if (following) return;
    const from = clock.now() >= end ? start : clock.now();
    setTest(from);
    play(true, from, true);
  };
  const leave = (at: number) => {
    play(false, at, false);
    setTest(undefined);
  };

  // taps further apart than TAP_GAP start a new run; no time starts over
  const tap = (at?: number) =>
    setTaps((run) =>
      at === undefined ? [] : [...(at - (run.at(-1) ?? -Infinity) > TAP_GAP ? [] : run), at],
    );

  useEffect(() => {
    sounds.enabled = (hitSounds || test !== undefined) && hears;
  }, [sounds, hitSounds, test, hears]);

  // a new song keeps the playhead where it was, playing if it was. a dropped song's url outlives it a little: its
  // element may still be reading it
  useEffect(() => {
    const at = clock.now();
    const was = clock.playing;
    const url =
      song && URL.createObjectURL(new Blob([song.bytes as BlobPart], { type: song.type }));
    clock.load(url);
    clock.seek(at);
    if (was) void clock.play();
    return () => {
      if (url) window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
  }, [clock, song]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `leave` only reads `live` and sets state.
  useEffect(() => {
    // a song shorter than the chart ends it as the chart's end does
    clock.onend = () => {
      const { test, link } = live.current;
      if (test !== undefined) leave(test);
      else link.transport({ playing: false });
    };
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const { chart, marks, end, doc, metronome, t: text, test, link } = live.current;
      const at = loop.current;
      if (at.glide) {
        const p = Math.min(1, (performance.now() - at.glide.at) / GLIDE_MS);
        clock.seek(at.glide.from + (at.glide.to - at.glide.from) * (1 - (1 - p) ** 3));
        if (p === 1) at.glide = undefined;
      }
      let now = clock.now();
      // a pause or a seek, here or from the other end, takes back what was scheduled past it
      if (
        at.last !== undefined &&
        (!clock.playing || (!stepped(at.last, now) && now !== at.last))
      ) {
        sounds.stop();
        at.ahead = now;
      }
      at.last = clock.playing ? now : undefined;
      if (now > end && clock.playing) {
        if (test !== undefined) return leave(test);
        link.transport({ playing: false, at: end });
        now = end;
      }
      if (clock.playing) {
        const to = now + AHEAD * clock.rate;
        const delay = (sec: number) => Math.max(0, (sec - now) / clock.rate);
        passed(chart.hits, at.ahead, to, (hit) => sounds.play(hit.type, delay(hit.sec)));
        if (metronome && stepped(at.ahead, to))
          for (let b = Math.floor(tickOf(marks, at.ahead) / TPB); ; b++) {
            const sec = secOf(marks, b * TPB);
            if (sec > to) break;
            if (sec > at.ahead) sounds.drum(b % doc.meta.bar === 0 ? 0 : 1, delay(sec));
          }
        at.ahead = to;
      } else at.ahead = now;
      for (const draw of frames) draw(now);
      if (elapsed.current) elapsed.current.textContent = clockTime(now);
      if (beat.current)
        beat.current.textContent = text.transport.beat((tickOf(marks, now) / TPB).toFixed(2));
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      clock.onend = undefined;
      sounds.close();
    };
  }, [clock, sounds, frames]);

  // one snap of the divisor from where the playhead is going, `by` snaps of `size` ticks
  const step = (by: number, size = TPB / live.current.view.divisor) => {
    const { marks } = live.current;
    const from = tickOf(marks, loop.current.glide?.to ?? clock.now()) / size;
    const to = by > 0 ? Math.floor(from + 1e-6) + by : Math.ceil(from - 1e-6) + by;
    seek(secOf(marks, Math.round(to * size)), true);
  };

  const changeView = (change: Partial<View>) => setView((view) => ({ ...view, ...change }));
  const divide = (by: number) =>
    changeView({
      divisor:
        DIVISORS[
          Math.min(
            DIVISORS.length - 1,
            Math.max(0, DIVISORS.indexOf(live.current.view.divisor) + by),
          )
        ],
    });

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
                () => changeView({ tool }),
              ]),
              ["q", () => changeView({ above: !live.current.view.above })],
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
        changeView({ zoom: Math.min(ZOOM.max, Math.max(ZOOM.min, zoom)) });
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

  const shared: Shared = {
    session: s,
    state,
    marks,
    raw,
    chart,
    issues,
    clock,
    song,
    start,
    end,
    playing,
    play,
    seek,
    frames,
    testing: test !== undefined,
    view,
    setView: changeView,
    gesture,
    taps,
    tap,
  };

  return (
    <EditorContext.Provider value={shared}>
      <div className={test === undefined ? "editor" : "editor editor-testing"} ref={root}>
        {/* while the project arrives from the paired end, nothing may edit it */}
        <div className="editor-edit" inert={readOnly}>
          <Stage cover={cover} />
          <section className="editor-lane" aria-label={t.lane.label}>
            <Lane />
            <Tracks />
          </section>
          <Panels
            setSong={(song) => setFiles({ song })}
            setCover={(cover) => setFiles({ cover })}
          />
        </div>
        <Overview />
        <div className="editor-transport">
          <button
            type="button"
            className="btn editor-play"
            disabled={following}
            onClick={() => play(!playing)}
          >
            {playing ? t.transport.pause : t.transport.play}
          </button>
          <span className="num editor-time" title={t.transport.time}>
            <span ref={elapsed} />
            <span ref={beat} className="meta" />
          </span>
          {/* biome-ignore lint/a11y/useSemanticElements: a fieldset's default styling would need a reset. */}
          <div className="seg" role="group" aria-label={t.transport.rate}>
            {RATES.map((r) => (
              <button
                key={r}
                type="button"
                className="seg-option"
                aria-pressed={rate === r}
                disabled={following}
                onClick={() => link.transport({ rate: r })}
              >
                {r * 100}%
              </button>
            ))}
          </div>
          {test === undefined && (
            <>
              {/* biome-ignore lint/a11y/useSemanticElements: a fieldset's default styling would need a reset. */}
              <div className="stepper" role="group" aria-label={t.transport.divisor}>
                <button
                  type="button"
                  className="step"
                  aria-label={t.transport.coarser}
                  disabled={view.divisor === DIVISORS[0]}
                  onClick={() => divide(-1)}
                >
                  −
                </button>
                <span className="num editor-divisor">1/{view.divisor}</span>
                <button
                  type="button"
                  className="step"
                  aria-label={t.transport.finer}
                  disabled={view.divisor === DIVISORS.at(-1)}
                  onClick={() => divide(1)}
                >
                  +
                </button>
              </div>
              <span className="editor-group">
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={!state.canUndo || readOnly}
                  onClick={s.undo}
                >
                  {t.transport.undo}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={!state.canRedo || readOnly}
                  onClick={s.redo}
                >
                  {t.transport.redo}
                </button>
              </span>
              {/* biome-ignore lint/a11y/useSemanticElements: a fieldset's default styling would need a reset. */}
              <div className="seg" role="group" aria-label={t.transport.sounds}>
                <button
                  type="button"
                  className="seg-option"
                  aria-pressed={metronome}
                  onClick={() => setMetronome(!metronome)}
                >
                  {t.transport.metronome}
                </button>
                <button
                  type="button"
                  className="seg-option"
                  aria-pressed={hitSounds}
                  onClick={() => setHitSounds(!hitSounds)}
                >
                  {t.transport.hitSounds}
                </button>
              </div>
            </>
          )}
          <span className="editor-group editor-end">
            {following ? (
              <span className="meta">{t.pair.testing}</span>
            ) : test === undefined ? (
              <button type="button" className="btn btn-ghost" onClick={startTest}>
                {t.test.start}
              </button>
            ) : (
              <>
                <span className="meta">{t.test.hint}</span>
                <button type="button" className="btn btn-ghost" onClick={() => leave(test)}>
                  {t.test.back}
                </button>
                <button type="button" className="btn" onClick={() => leave(clock.now())}>
                  {t.test.stay}
                </button>
              </>
            )}
            {test === undefined && <Export />}
            {test === undefined && <Pair link={link} as={as} signedIn={signedIn} />}
          </span>
        </div>
      </div>
    </EditorContext.Provider>
  );
}

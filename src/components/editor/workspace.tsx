import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { bake, type Side, secOf, TPB, tempo, tickOf, verify } from "../../coo";
import type { Link as EditorLink } from "../../editor-link";
import { freeChart, parseChart } from "../../player/chart";
import { type Clock, passed, stepped } from "../../player/clock";
import { HitSounds } from "../../player/hit-sounds";
import { Group } from "../primitives";
import { EditorContext, type Editor as Shared, useEditorT, type View } from "./context";
import { Export } from "./export";
import type { Files, Open } from "./index";
import { useKeys } from "./keys";
import { Lane } from "./lane";
import { Overview } from "./overview";
import { linkedTo, Pair, useLink } from "./pair";
import { Panels } from "./panels";
import { Stage } from "./stage";
import { Tracks } from "./tracks";

const DIVISORS = [1, 2, 3, 4, 6, 8, 12, 16];
const RATES = [0.25, 0.5, 0.75, 1];
/** hit sounds and the metronome are scheduled this far ahead of the frame, in seconds of audio */
const AHEAD = 0.1;
const GLIDE_MS = 120;
/** taps further apart than this, in ms, start a new run */
const TAP_GAP = 2000;

/** m:ss.mmm, signed */
function clockTime(seconds: number) {
  const ms = Math.round(Math.abs(seconds) * 1000);
  const m = Math.floor(ms / 60000);
  const s = ((ms % 60000) / 1000).toFixed(3).padStart(6, "0");
  return `${seconds < 0 ? "-" : ""}${m}:${s}`;
}

export function Workspace({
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
  // a drag parses a chart per preview: the one replaced is freed once the new one is drawn
  const drawn = useRef(chart);
  useEffect(() => {
    if (drawn.current !== chart) freeChart(drawn.current);
    drawn.current = chart;
  }, [chart]);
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

  // no `at` starts the run over
  const tap = (at?: number) =>
    setTaps((run) =>
      at === undefined ? [] : [...(at - (run.at(-1) ?? -Infinity) > TAP_GAP ? [] : run), at],
    );

  useEffect(() => {
    sounds.enabled = (hitSounds || test !== undefined) && hears;
  }, [sounds, hitSounds, test, hears]);

  // a new song keeps the playhead and the playing state, a dropped song's url lives a little longer
  // because its element may still be reading it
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

  useKeys(root, live, {
    clock,
    gesture,
    play,
    seek,
    tap,
    setView: changeView,
    step,
    divide,
    startTest,
    leave,
  });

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
          <Group label={t.transport.rate}>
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
          </Group>
          {test === undefined && (
            <>
              <Group label={t.transport.divisor} className="stepper">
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
              </Group>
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
              <Group label={t.transport.sounds}>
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
              </Group>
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

import { Button, cx, Minus, Plus, Segments, StepButton } from "judgeline";
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { bake, DIVISORS, type Side, secOf, TPB, tempo, tickOf, verify } from "../../coo";
import type { Link as EditorLink } from "../../editor-link";
import { freeChart, parseChart } from "../../player/chart";
import { type Clock, passed, stepped } from "../../player/clock";
import { HitSounds } from "../../player/hit-sounds";
import { useEffects, useStage } from "../../player/stage";
import { Note } from "../primitives";
import { commands, type Live, nextDivisor, titled } from "./commands";
import { EditorContext, type Editor as Shared, useEditorT, type View } from "./context";
import { Press, ROW, SMALL } from "./controls";
import { Export } from "./export";
import { useProjectFiles } from "./files";
import type { Media, Open } from "./index";
import { useKeys, usePinch } from "./keys";
import { Lane } from "./lane";
import { Overview } from "./overview";
import { linkedTo, Pair, useLink } from "./pair";
import { Commands, Toolbar } from "./palette";
import { Panels } from "./panels";
import { Stage } from "./stage";
import { Tracks } from "./tracks";

const RATES = [0.25, 0.5, 0.75, 1];
/** hit sounds and the metronome are scheduled this far ahead of the frame, in seconds of audio */
const AHEAD = 0.1;
const GLIDE_MS = 120;
/** taps further apart than this, in ms of the song, start a new run */
const TAP_GAP = 2000;

// one screen: the stage and its panels left, the lane right, the whole song and the transport under.
// a phone stacks them, and a test play only keeps the stage, the song and the transport
const LAYOUT =
  "flex flex-1 flex-col gap-3 min-[56em]:grid min-[56em]:min-h-0 min-[56em]:grid-cols-2 xl:grid-cols-[4fr_5fr] min-[56em]:grid-rows-[minmax(0,3fr)_minmax(11rem,2fr)_3rem_auto]";
const TESTING =
  "flex flex-1 flex-col gap-3 min-[56em]:grid min-[56em]:min-h-0 min-[56em]:grid-rows-[minmax(0,1fr)_3rem_auto]";
const STEP = "h-8 w-9 pointer-coarse:h-10";

/** m:ss.mmm, signed */
function clockTime(seconds: number) {
  const ms = Math.round(Math.abs(seconds) * 1000);
  const m = Math.floor(ms / 60000);
  const s = ((ms % 60000) / 1000).toFixed(3).padStart(6, "0");
  return `${seconds < 0 ? "-" : ""}${m}:${s}`;
}

/** a document baked and parsed for the stage, the lane's hits and the checks */
function baked(doc: Live["doc"]) {
  const raw = bake(doc);
  return { doc, raw, chart: parseChart(raw, true) };
}

export function Workspace({
  s,
  song,
  cover,
  stamp,
  setMedia,
  clock,
  link,
  as,
  signedIn,
}: Open & {
  setMedia: (media: Media) => void;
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
  const [lane] = useState<Shared["lane"]>({});
  const [view, setView] = useState<View>({
    zoom: 320,
    divisor: 4,
    xGrid: 0.5,
    tool: "select",
    above: true,
    snapping: true,
    multi: false,
    tracks: "motion",
    layer: 0,
    ghosts: false,
    metronome: false,
    hitSounds: true,
  });
  const [palette, setPalette] = useState(false);
  // the time a test play started from while it runs, and the taps (ms of the song) of the run for BPM
  const [test, setTest] = useState<number>();
  const [taps, setTaps] = useState<number[]>([]);
  const marks = useMemo(() => tempo(doc.bpm), [doc.bpm]);
  // baked once per frame at most, however fast a drag previews: the frame loop bakes the latest document
  const [made, setMade] = useState(() => baked(doc));
  const { raw, chart } = made;
  // the chart replaced is freed once the new one is drawn
  const drawn = useRef(chart);
  useEffect(() => {
    if (drawn.current !== chart) freeChart(drawn.current);
    drawn.current = chart;
  }, [chart]);
  const checked = useDeferredValue(doc);
  const issues = useMemo(() => verify(checked, song?.duration), [checked, song]);
  const start = Math.min(0, -doc.offset);
  const end = Math.max(chart.duration, (song?.duration ?? 60) - doc.offset);
  const files = useProjectFiles(doc.id, doc.files, stamp);
  const [background, setBackground] = useState<string>();
  useEffect(() => {
    if (!cover) return setBackground(undefined);
    const url = URL.createObjectURL(new Blob([cover.bytes as BlobPart], { type: cover.type }));
    setBackground(url);
    return () => URL.revokeObjectURL(url);
  }, [cover]);
  const scene = useStage(files, sounds);
  // the author sees the effects whatever the motion asked for
  const effects = useEffects(chart, files.shaders, background, true);
  const root = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLElement>(null);
  const elapsed = useRef<HTMLSpanElement>(null);
  const beat = useRef<HTMLSpanElement>(null);
  // the hits and beats are scheduled up to `ahead`; a glide eases a paused seek to its end
  const loop = useRef<{
    ahead: number;
    glide?: { from: number; to: number; at: number };
    /** the last frame's time while playing */
    last?: number;
  }>({ ahead: 0 });

  // what the frame loop, the keys and the commands read, set while rendering so the toolbar's conditions see it
  const latest = {
    s,
    doc,
    marks,
    chart,
    made,
    start,
    end,
    view: { ...view, metronome: view.metronome && test === undefined && hears },
    t,
    test,
    link,
    readOnly,
    following,
  };
  const live = useRef(latest);
  live.current = latest;
  useEffect(() => {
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
  // taps are in ms of the song, so a slowed song is tapped slower. a new rate shifts them past TAP_GAP: a new run
  const tap = (at?: number) => {
    if (at === undefined) return setTaps([]);
    const ms = at * clock.rate;
    setTaps((run) => [...(Math.abs(ms - (run.at(-1) ?? ms)) > TAP_GAP ? [] : run), ms]);
  };

  useEffect(() => {
    sounds.enabled = (view.hitSounds || test !== undefined) && hears;
  }, [sounds, view.hitSounds, test, hears]);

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
      const { s, made, marks, end, doc, view, t: text, test, link } = live.current;
      // the document of the latest preview is baked now, and drawn from the next render
      let { chart } = live.current;
      if (s.state.doc !== made.doc) {
        const next = baked(s.state.doc);
        live.current.made = next;
        chart = next.chart;
        setMade(next);
      }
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
        passed(chart.hits, at.ahead, to, (hit) => sounds.play(hit.type, delay(hit.sec), hit.sound));
        if (view.metronome && stepped(at.ahead, to))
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
    changeView({ divisor: nextDivisor(live.current.view.divisor, by) });

  // made once: the commands read `live` and the session when they run
  const [list] = useState(() =>
    commands({
      live,
      clock,
      gesture,
      lane,
      play,
      seek,
      tap,
      setView: changeView,
      step,
      divide,
      startTest,
      palette: () => setPalette(true),
    }),
  );
  useKeys(root, live, list, { clock, gesture, setView: changeView, step, leave });
  usePinch(area, live, { clock, gesture, setView: changeView, seek });
  const keyed = (id: string) => list.find((c) => c.id === id);

  const shared: Shared = {
    session: s,
    state,
    marks,
    raw,
    chart,
    issues,
    files,
    clock,
    song,
    cover,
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
    lane,
    commands: list,
    taps,
    tap,
  };

  return (
    <EditorContext.Provider value={shared}>
      <div className={test === undefined ? LAYOUT : TESTING} ref={root}>
        {/* while the project arrives from the paired end, nothing may edit it */}
        <div className="contents" inert={readOnly}>
          <Stage scene={scene} effects={effects} background={background} />
          <section
            className={cx(
              "grid min-h-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] grid-rows-[auto_minmax(0,1fr)] gap-0.5 max-[56em]:order-3 max-[56em]:h-[60svh] min-[56em]:col-start-2 min-[56em]:row-span-2",
              test !== undefined && "hidden!",
            )}
            aria-label={t.lane.label}
            ref={area}
          >
            <Lane />
            <Tracks />
          </section>
          <Panels setMedia={setMedia} />
        </div>
        <Overview />
        <div className="col-span-full flex flex-wrap items-center gap-x-2.5 gap-y-2 px-1.5 max-[56em]:order-2">
          <Button
            className={cx(SMALL, "min-w-22")}
            disabled={following}
            title={titled(playing ? t.transport.pause : t.transport.play, keyed("play"))}
            onClick={() => play(!playing)}
          >
            {playing ? t.transport.pause : t.transport.play}
          </Button>
          <span className="grid min-w-26 leading-tight" title={t.transport.time}>
            <span ref={elapsed} />
            <span ref={beat} className="text-dim text-sm" />
          </span>
          <Segments aria-label={t.transport.rate}>
            {RATES.map((r) => (
              <Press
                key={r}
                pressed={rate === r}
                disabled={following}
                onClick={() => link.transport({ rate: r })}
              >
                {r * 100}%
              </Press>
            ))}
          </Segments>
          {test === undefined && (
            <>
              <Segments aria-label={t.transport.divisor} className="items-center gap-1.5">
                <StepButton
                  className={STEP}
                  aria-label={t.transport.coarser}
                  title={titled(t.transport.coarser, keyed("coarser"))}
                  disabled={view.divisor === DIVISORS[0]}
                  onClick={() => divide(-1)}
                >
                  <Minus />
                </StepButton>
                <span className="min-w-10 text-center">1/{view.divisor}</span>
                <StepButton
                  className={STEP}
                  aria-label={t.transport.finer}
                  title={titled(t.transport.finer, keyed("finer"))}
                  disabled={view.divisor === DIVISORS.at(-1)}
                  onClick={() => divide(1)}
                >
                  <Plus />
                </StepButton>
              </Segments>
              <span className={ROW}>
                <Button
                  look="glass"
                  className={SMALL}
                  title={titled(t.transport.undo, keyed("undo"))}
                  disabled={!state.canUndo || readOnly}
                  onClick={s.undo}
                >
                  {t.transport.undo}
                </Button>
                <Button
                  look="glass"
                  className={SMALL}
                  title={titled(t.transport.redo, keyed("redo"))}
                  disabled={!state.canRedo || readOnly}
                  onClick={s.redo}
                >
                  {t.transport.redo}
                </Button>
              </span>
              <Segments aria-label={t.transport.sounds}>
                <Press
                  pressed={view.metronome}
                  onClick={() => changeView({ metronome: !view.metronome })}
                >
                  {t.transport.metronome}
                </Press>
                <Press
                  pressed={view.hitSounds}
                  onClick={() => changeView({ hitSounds: !view.hitSounds })}
                >
                  {t.transport.hitSounds}
                </Press>
              </Segments>
            </>
          )}
          <div className={cx(ROW, "min-[56em]:ms-auto")}>
            {following ? (
              <Note>{t.pair.testing}</Note>
            ) : test === undefined ? (
              <>
                <Button
                  look="glass"
                  className={SMALL}
                  title={titled(t.commands.palette, keyed("palette"))}
                  onClick={() => setPalette(true)}
                >
                  {t.transport.commands}
                </Button>
                <Button
                  look="glass"
                  className={SMALL}
                  title={titled(t.test.start, keyed("test"))}
                  onClick={startTest}
                >
                  {t.test.start}
                </Button>
              </>
            ) : (
              <>
                <Note className="max-[56em]:basis-full">{t.test.hint}</Note>
                <Button look="glass" className={SMALL} onClick={() => leave(test)}>
                  {t.test.back}
                </Button>
                <Button className={SMALL} onClick={() => leave(clock.now())}>
                  {t.test.stay}
                </Button>
              </>
            )}
            {test === undefined && <Export />}
            {test === undefined && <Pair link={link} as={as} signedIn={signedIn} />}
          </div>
        </div>
        {test === undefined && !readOnly && <Toolbar palette={() => setPalette(true)} />}
        {palette && <Commands close={() => setPalette(false)} />}
      </div>
    </EditorContext.Provider>
  );
}

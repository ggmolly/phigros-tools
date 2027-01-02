import {
  Button,
  cx,
  FieldHint,
  FieldLabel,
  Icon,
  Minus,
  PlaySolid,
  Plus,
  Segment,
  Segments,
  Setting,
  Sliders,
  StepButton,
  Switch,
  toast,
} from "judgeline";
import {
  type KeyboardEvent as KeyPress,
  type ReactNode,
  type Ref,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Mod, rateOf } from "../coo";
import type { Files } from "../fancharts";
import { useT } from "../i18n";
import type { Chart } from "../player/chart";
import { Clock, follow, passed, stepped } from "../player/clock";
import { HitSounds } from "../player/hit-sounds";
import {
  type Art,
  BACKGROUND,
  boxOf,
  drawHud,
  drawScene,
  loadArt,
  type Play,
} from "../player/render";
import { useEffects, useStage } from "../player/stage";
import { barsPath, strainBars } from "../player/strain";
import { mistakesOf } from "../replay-play";
import { shareLink } from "../share";
import { Slider } from "./primitives";

const SPEEDS = [0.1, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
/** the seek bar's difficulty curve, in bars */
const BARS = 64;
/** how long the controls stay over a playing chart once the pointer rests, in ms */
const IDLE_AFTER = 2500;

/** where t falls between start and end, from 0 to 1 */
const along = (t: number, start: number, end: number) => (t - start) / (end - start);
const VOLUME_KEY = "chart-player-volume";
const OFFSET_KEY = "chart-player-offset";
const CHART_OFFSETS_KEY = "chart-player-offsets";
const MARKED_KEY = "chart-player-judgements";
/** the offset stepper's nudge, in ms */
const OFFSET_STEP = 5;
/** how long before its note a jump lands, so it can be seen coming, in seconds */
const JUMP_LEAD = 1;
/** a phone held sideways, which has room for the chart alone */
const SIDEWAYS = "(orientation: landscape) and (max-height: 30em)";

/** as wide as its height in the window lets it be, `--head` being what the page has over it */
const PLACE =
  "relative mx-auto w-[min(100%,var(--tall)*16/9)] scroll-mt-(--topbar) shadow-2xl [--tall:calc(100svh-var(--topbar)-var(--head,6.5rem))] [@media(max-height:30em)]:landscape:[--tall:100svh]";
// over the whole page on an iPhone, which has no full screen for a page's elements and can't lock its screen
// sideways: the player is turned in it
const FULL =
  "fixed inset-0 z-40 grid place-items-center bg-black [--tall:100svh] [--wide:100vw] max-sm:portrait:inset-[50%_auto_auto_50%] max-sm:portrait:h-(--tall) max-sm:portrait:w-(--wide) max-sm:portrait:-translate-1/2 max-sm:portrait:rotate-90 max-sm:portrait:[--tall:100vw] max-sm:portrait:[--wide:100dvh]";
const STAGE = "relative aspect-video overflow-hidden bg-black";
/** the controls, over the chart until it rests */
const BAR =
  "absolute inset-x-0 bottom-0 flex flex-col gap-2 bg-black/85 px-5 pt-2.5 pb-3.5 transition-opacity duration-300 group-data-idle/player:not-has-focus-visible:pointer-events-none group-data-idle/player:not-has-focus-visible:opacity-0 [@media(max-height:30em)]:landscape:gap-1 [@media(max-height:30em)]:landscape:px-4 [@media(max-height:30em)]:landscape:py-1.5";
/** on an upright phone they sit under the chart and never fade, and the settings are a sheet */
const BAR_UNDER =
  "max-sm:pointer-events-auto! max-sm:static max-sm:px-3 max-sm:py-2.5 max-sm:opacity-100!";
const SHEET =
  "max-sm:fixed max-sm:inset-[auto_0_0] max-sm:z-10 max-sm:max-h-[85svh] max-sm:w-auto max-sm:pb-7 max-sm:shadow-[0_0_0_100vmax_rgb(0_0_0/0.55)]";
/** the bar's other buttons, next to the white one that plays */
const CONTROL =
  "min-h-10 shrink-0 plate-clear px-2.5 leading-tight aria-expanded:plate-white aria-expanded:text-ink max-[26rem]:px-1.5";
const ICON = `${CONTROL} w-11 px-0 max-[26rem]:w-10 max-[26rem]:px-0`;
/** the phone's fingers need taller controls in the settings */
const TALL = "max-sm:h-11 max-sm:min-h-11";
const CURVE = "absolute bottom-0 h-7 w-full";
// seconds behind a live play's frames: drawn MARGIN behind so notes in their judgment windows don't fade as missed,
// started DELAY behind, and waits RESUME once they're late
const LIVE_MARGIN = 0.3;
const LIVE_DELAY = 2;
const LIVE_RESUME = 1;

function savedVolume() {
  try {
    const saved = localStorage.getItem(VOLUME_KEY);
    const volume = Number(saved);
    return saved !== null && volume >= 0 && volume <= 1 ? volume : 0.5;
  } catch {
    return 0.5;
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
}

/** the user's offset in ms for a chart: the one shared by every chart, unless the chart keeps its own */
function useOffset(chartKey: string) {
  const [shared, setShared] = useState(() => readJson(OFFSET_KEY, 0));
  const [charts, setCharts] = useState(() =>
    readJson<Record<string, number>>(CHART_OFFSETS_KEY, {}),
  );
  // pinning after nudging moves this visit's nudges to the chart, so the shared offset is left as it was
  const [opened] = useState(shared);
  const own = charts[chartKey];
  const saveShared = (ms: number) => {
    setShared(ms);
    localStorage.setItem(OFFSET_KEY, String(ms));
  };
  const saveOwn = (ms: number | undefined) => {
    const next = { ...charts };
    if (ms === undefined) delete next[chartKey];
    else next[chartKey] = ms;
    setCharts(next);
    localStorage.setItem(CHART_OFFSETS_KEY, JSON.stringify(next));
  };
  return {
    offset: own ?? shared,
    shared,
    pinned: own !== undefined,
    change: (ms: number) => (own === undefined ? saveShared(ms) : saveOwn(ms)),
    pin: (on: boolean) => {
      saveOwn(on ? (own ?? shared) : undefined);
      if (on) saveShared(opened);
    },
  };
}

const msLabel = (ms: number) => `${ms > 0 ? `+${ms}` : ms} ms`;

/** m:ss, from 0 */
export function clockTime(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** the player's place until its chart comes, `retry` asking for it again after an error */
export function PlayerWaiting({ error, retry }: { error?: string; retry: () => void }) {
  const t = useT();
  return (
    <div className={PLACE}>
      <div
        className={`${STAGE} grid place-content-center justify-items-center gap-4 p-4 text-center`}
        role="status"
      >
        <p className="text-dim">{error ?? t.player.loading}</p>
        {error && <Button onClick={retry}>{t.common.retry}</Button>}
      </div>
    </div>
  );
}

/** what the page of a player says over it: where it comes from, its song, then its levels or its result */
export function PlayerHead({
  back,
  title,
  children,
  end,
}: {
  back: ReactNode;
  title: ReactNode;
  children: ReactNode;
  end: ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2.5 px-2.5">
      {back}
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3.5 gap-y-0.5 sm:basis-96">
        <h1 className="wrap-break-word min-w-0 text-2xl leading-tight">{title}</h1>
        {children}
      </div>
      {end}
    </div>
  );
}

/** a setting over what changes it, its value said at its end */
function Value({
  label,
  value,
  className,
  children,
}: {
  label: string;
  value: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx("base:grid gap-2", className)}>
      <div className="flex items-baseline justify-between gap-3 text-lg">
        <span>{label}</span>
        <span className="text-base text-dim">{value}</span>
      </div>
      {children}
    </div>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <Setting className="flex-nowrap justify-between max-sm:min-h-11">
      <div className="min-w-0">
        <FieldLabel>{label}</FieldLabel>
        {hint && <FieldHint>{hint}</FieldHint>}
      </div>
      <Switch checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </Setting>
  );
}

/** plays from just before a time of the chart, brought back into view */
export type Watch = (t: number) => void;

export function ChartPlayer({
  chart,
  strains,
  background,
  music,
  title,
  level,
  startAt = 0,
  files,
  overlay,
  play,
  live,
  chartKey,
  watch,
}: {
  chart: Chart;
  /** strainsOf the chart's file */
  strains: Float64Array;
  background: string;
  /** the song's music, streamed (public/music, see scripts/build-music.ts) */
  music: string;
  title: string;
  level: string;
  startAt?: number;
  /** where the files it names are (its lines' images, its hit sounds, videos and shaders) */
  files?: Files;
  /** drawn over the chart each frame, at chart time t on a W×H canvas */
  overlay?: (ctx: CanvasRenderingContext2D, t: number, W: number, H: number) => void;
  /** a replay's judged play: the chart is drawn as it was played, its hit sounds where notes were hit */
  play?: Play & { hits: Chart["hits"] };
  /** a play followed as it's played: the song time its frames reached so far, which time never passes */
  live?: () => number;
  /** names the chart for the offset kept for it alone */
  chartKey: string;
  watch?: Ref<Watch>;
}) {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const scrub = useRef<HTMLInputElement>(null);
  const timeline = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [settings, setSettings] = useState(false);
  const [fullscreen, setFullscreen] = useState(() => matchMedia(SIDEWAYS).matches);
  // the controls fade out over a playing chart once the pointer rests, a touch on the chart brings them back
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef(0);
  const tapWakes = useRef(false);
  const elapsed = useRef<HTMLSpanElement>(null);
  // a replay played with Half Time or Nightcore runs at their speed, under the viewer's own, its pitch following
  const mods = play?.mods ?? 0;
  const base = rateOf(mods);
  const [clock] = useState(() => new Clock(base === 1));
  const [volume, setVolume] = useState(savedVolume);
  const [hitSounds] = useState(() => {
    const sounds = new HitSounds();
    sounds.setVolume(volume);
    return sounds;
  });
  const lastT = useRef(0);
  const stalled = useRef(false); // a live play waits for its frames
  const behind = useRef(true); // a live play keeps near its player until the viewer seeks
  const jumped = useRef(Number.NEGATIVE_INFINITY);
  const reached = useRef(Number.NEGATIVE_INFINITY); // the mistake last jumped to
  const [muted, setMuted] = useState(false);
  const [art, setArt] = useState<Art>();
  const [playing, setPlaying] = useState(false);
  const [audioDuration, setAudioDuration] = useState(0);
  const [rate, setRate] = useState(1);
  const [hitSoundsOn, setHitSoundsOn] = useState(true);
  const [marked, setMarked] = useState(() => readJson(MARKED_KEY, false));
  /** the user's offset in ms: positive makes the notes come later against the song */
  const { offset, shared, pinned, change: changeOffset, pin } = useOffset(chartKey);
  /** seconds into the song where chart time 0 falls */
  const lead = chart.offset + offset / 1000;
  useEffect(() => {
    clock.lead = lead;
  }, [clock, lead]);
  const duration = Math.max(chart.duration, audioDuration - lead);
  const start = Math.min(0, -lead);
  const offsetRange = Math.max(1000, Math.ceil(Math.abs(offset) / 1000) * 1000);
  // a replay's bads and misses, then its goods (blue, like in the game), as lines above the seek bar where they happened
  const marks = useMemo(() => {
    const lines = ["", ""];
    for (const note of play?.judged.values() ?? []) {
      if (note.judgement === "perfect") continue;
      const x = along(note.hit ?? note.end, start, duration) * 1000;
      lines[note.judgement === "good" ? 1 : 0] += `M${x.toFixed(1)} 0V10`;
    }
    return lines[0] || lines[1] ? lines : undefined;
  }, [play, start, duration]);
  const mistakes = useMemo(
    () => (play && !live ? mistakesOf(play).map(({ at }) => at) : []),
    [play, live],
  );
  const curve = useMemo(
    () => barsPath(strainBars(strains, start, duration, BARS)),
    [strains, start, duration],
  );

  useEffect(() => {
    void loadArt().then(setArt);
  }, []);
  const stage = useStage(files, hitSounds);
  // Flashlight plays in the dark
  const effects = useEffects(chart, files?.shaders, mods & Mod.FL ? undefined : background);

  // the player is remounted per song, so its music is made once
  // biome-ignore lint/correctness/useExhaustiveDependencies: volume and rate follow their setters afterwards.
  useEffect(() => {
    clock.setVolume(volume);
    clock.setRate(rate * base);
    clock.onduration = () => setAudioDuration(clock.duration);
    clock.onend = () => setPlaying(false);
    clock.load(music);
    return () => clock.pause();
  }, [music]);

  useEffect(
    () => () => {
      hitSounds.close();
      window.clearTimeout(idleTimer.current);
    },
    [hitSounds],
  );

  useEffect(() => {
    const change = () => setFullscreen(document.fullscreenElement === root.current);
    // a phone turned sideways fills its screen with the chart, turned back it shows the page again
    const sideways = matchMedia(SIDEWAYS);
    const turn = () => document.fullscreenElement || setFullscreen(sideways.matches);
    document.addEventListener("fullscreenchange", change);
    sideways.addEventListener("change", turn);
    return () => {
      document.removeEventListener("fullscreenchange", change);
      sideways.removeEventListener("change", turn);
    };
  }, []);

  // the page doesn't scroll behind it
  useEffect(() => {
    if (!fullscreen) return;
    document.documentElement.classList.add("overflow-hidden");
    return () => document.documentElement.classList.remove("overflow-hidden");
  }, [fullscreen]);

  // an iPhone's full screen is only styles, so Escape leaves it here
  useEffect(() => {
    if (!fullscreen || settings) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFullscreen(false);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [fullscreen, settings]);

  // the settings close on a press anywhere but the controls, or on Escape
  useEffect(() => {
    if (!settings) return;
    const press = (event: PointerEvent) => {
      if (!bar.current?.contains(event.target as Node)) setSettings(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSettings(false);
    };
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", key);
    };
  }, [settings]);

  const seek = (t: number, play: boolean) => {
    clock.seek(t);
    if (play) void clock.play().then((audible) => setMuted(!audible));
    else clock.pause();
    setPlaying(play);
  };

  useImperativeHandle(watch, () => (t: number) => {
    hitSounds.start();
    seek(Math.max(start, t - JUMP_LEAD), true);
    root.current!.scrollIntoView({ block: "nearest" });
  });

  // a live play starts playing, which a browser allows once the page was clicked (the player picked)
  // biome-ignore lint/correctness/useExhaustiveDependencies: seek only reads refs; start over per chart.
  useEffect(() => {
    if (live) hitSounds.start();
    seek(startAt, live !== undefined);
  }, [chart, startAt]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: seek only reads refs; restart the loop per chart.
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const el = canvas.current;
      const ctx = el?.getContext("2d");
      if (!el || !ctx || !art) return;
      const dpr = window.devicePixelRatio || 1;
      const W = Math.round(el.clientWidth * dpr);
      const H = Math.round(el.clientHeight * dpr);
      if (el.width !== W || el.height !== H) Object.assign(el, { width: W, height: H });
      // the chart's box on the canvas, all of it but for a chart giving its shape
      const scene = stage.current;
      let w = W;
      let h = H;
      scene.x = 0;
      scene.y = 0;
      if (chart.aspect) [scene.x, scene.y, w, h] = boxOf(chart, W, H);
      scene.backdrop = effects?.backdrop(W, H, dpr);
      scene.effects = effects;
      let t = clock.now();
      if (t > duration) {
        t = duration;
        seek(t, false);
      }
      const head = live && live() - LIVE_MARGIN;
      if (head !== undefined && clock.playing && t > head) {
        t = Math.max(start, head);
        seek(t, false);
        stalled.current = true;
      } else if (head !== undefined && stalled.current && head - t > LIVE_RESUME) {
        stalled.current = false;
        seek(t, true);
      } else if (head !== undefined && behind.current && head - t > LIVE_DELAY + LIVE_RESUME) {
        // what came at once (a play followed late) is skipped to near where it is. a skip that didn't take (music
        // from a server without ranges can't seek) isn't asked again every frame
        behind.current = t >= jumped.current - LIVE_RESUME;
        if (behind.current) {
          t = head + LIVE_MARGIN - LIVE_DELAY;
          jumped.current = t;
          seek(t, clock.playing);
        }
      }
      // notes passed since the last frame get their hit sound, unless that jump was a seek
      const prev = lastT.current;
      lastT.current = t;
      const hits = play?.hits ?? chart.hits;
      if (clock.playing) passed(hits, prev, t, (hit) => hitSounds.play(hit.type, 0, hit.sound));
      // Nightcore's drums, a half beat apart from the chart's start, at the first line's tempo (halved from 300)
      if (mods & Mod.NC && clock.playing && stepped(prev, t)) {
        let bpm = chart.lines[0]!.bpm;
        while (bpm >= 300) bpm /= 2;
        const half = 30 / bpm;
        for (let i = Math.max(0, Math.floor(prev / half) + 1); i * half <= t; i++)
          hitSounds.drum(i);
      }
      if (chart.videos)
        for (const video of chart.videos) {
          const element = scene.videos.get(video.file);
          if (element) follow(element, t - video.s, clock.playing, clock.rate);
        }
      drawScene(ctx, art, chart, t, w, h, play, scene, marked);
      drawHud(ctx, chart, t, duration, w, h, title, level, play, scene);
      effects?.run(ctx, t, true, scene.x, scene.y, w, h);
      overlay?.(ctx, t, W, H);
      // the seek bar and clock follow playback without re-rendering React every frame
      if (scrub.current) scrub.current.value = String(t);
      timeline.current?.style.setProperty("--p", String(along(t, start, duration)));
      if (elapsed.current) elapsed.current.textContent = clockTime(t);
      scrub.current?.setAttribute("aria-valuetext", clockTime(t));
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [
    chart,
    duration,
    start,
    title,
    level,
    art,
    hitSounds,
    overlay,
    play,
    mods,
    live,
    effects,
    marked,
  ]);

  // a live play starts near where its player is
  const toggle = () => {
    hitSounds.start();
    stalled.current = false;
    behind.current = true;
    jumped.current = Number.NEGATIVE_INFINITY;
    const t = live && !muted ? Math.max(start, live() - LIVE_DELAY) : clock.now();
    seek(t >= duration ? 0 : t, muted || !playing);
  };

  const changeRate = (speed: number) => {
    const next = Math.round(Math.min(2, Math.max(0.1, speed)) * 100) / 100;
    clock.setRate(next * base);
    setRate(next);
  };

  const jumpToFirstNote = () => {
    const first = chart.hits[0]?.sec ?? 0;
    seek(Math.max(start, first - JUMP_LEAD), playing);
  };

  // a jump lands before its mistake, so the next one is looked for past it until it's played
  const jumpToNextMistake = () => {
    const now = clock.now();
    const ahead = reached.current - now;
    const from = ahead > 0 && ahead < JUMP_LEAD + 0.1 ? reached.current : now;
    reached.current = mistakes.find((time) => time > from) ?? mistakes[0]!;
    seek(Math.max(start, reached.current - JUMP_LEAD), playing);
  };

  const changeVolume = (next: number) => {
    setVolume(next);
    clock.setVolume(next);
    hitSounds.setVolume(next);
    localStorage.setItem(VOLUME_KEY, String(next));
  };

  const copyLink = () => {
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("t", String(Math.max(0, Math.floor(clock.now()))));
    // it lies over the controls of a full screen, so it doesn't stay long
    void shareLink(url.toString()).then(
      (done) => done && toast(t.player.linkCopied, { seconds: 2 }),
    );
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (fullscreen || !document.fullscreenEnabled) setFullscreen(!fullscreen);
    // a phone turns the chart sideways, a desktop refuses the lock
    else
      void root.current
        ?.requestFullscreen()
        .then(() => screen.orientation.lock("landscape"))
        .catch(() => undefined);
  };

  const wake = () => {
    setIdle(false);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => setIdle(true), IDLE_AFTER);
  };

  const keyToggles = (event: KeyPress<HTMLElement>) => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    toggle();
  };

  const running = playing && !muted;
  const toggleSettings = () => setSettings(!settings);
  const time = <span ref={elapsed}>0:00</span>;
  const volumeSlider = (className: string) => (
    <Slider
      className={className}
      value={volume}
      min={0}
      max={1}
      step={0.01}
      label={t.player.musicVolume}
      onChange={changeVolume}
    />
  );
  return (
    <div
      ref={root}
      className={`group/player ${fullscreen ? FULL : PLACE}`}
      data-idle={idle && running && !settings ? "" : undefined}
      onPointerMove={wake}
      onPointerDown={wake}
    >
      <div className={cx(STAGE, fullscreen && "w-[min(var(--wide),var(--tall)*16/9)]")}>
        {/* Flashlight plays in the dark. a chart's box is dimmed on the canvas, its effects draw the background there */}
        {!(mods & Mod.FL) && !effects && (
          <img
            src={background}
            alt=""
            className="absolute inset-0 size-full scale-105 object-cover blur-[0.625rem] brightness-(--brightness)"
            style={{ "--brightness": chart.dim === undefined ? 0.3 : BACKGROUND }}
          />
        )}
        {/* biome-ignore lint/a11y/useSemanticElements: a canvas can't be a button */}
        <canvas
          ref={canvas}
          className="absolute inset-0 size-full cursor-pointer group-data-idle/player:cursor-none"
          tabIndex={0}
          role="button"
          aria-label={running ? t.player.pause : t.player.play}
          onKeyDown={keyToggles}
          onPointerDown={(event) => {
            // a touch while the controls are hidden only brings them back
            tapWakes.current =
              event.pointerType !== "mouse" && getComputedStyle(bar.current!).opacity === "0";
          }}
          onClick={() => tapWakes.current || toggle()}
        />
      </div>
      <div ref={bar} className={cx(BAR, !fullscreen && BAR_UNDER)}>
        <div
          ref={timeline}
          className="relative h-10 outline-offset-3 has-focus-visible:outline-2 has-focus-visible:outline-glow"
        >
          {marks && (
            <svg
              className="absolute top-0 h-2 w-full stroke-2 *:[vector-effect:non-scaling-stroke]"
              viewBox="0 0 1000 10"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path className="stroke-[rgb(160_225_255)]" d={marks[1]} />
              <path className="stroke-[#ff5b5b]" d={marks[0]} />
            </svg>
          )}
          {[
            `${CURVE} fill-white/30`,
            `${CURVE} fill-white [clip-path:inset(0_calc(100%-var(--p,0)*100%)_0_0)]`,
          ].map((className) => (
            <svg
              key={className}
              className={className}
              viewBox={`0 0 ${BARS * 10} 100`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d={curve} />
            </svg>
          ))}
          <span
            className="slanted pointer-events-none absolute -top-1 bottom-0 left-[calc(var(--p,0)*100%)] -ml-0.5 w-1 bg-white"
            aria-hidden="true"
          />
          {/* a hairline thumb, so a press lands on the time under it. turned, it keeps the finger that would scroll the page */}
          <input
            ref={scrub}
            type="range"
            className={cx(
              "absolute inset-0 z-1 size-full cursor-pointer appearance-none opacity-0 [&::-moz-range-thumb]:h-10 [&::-moz-range-thumb]:w-px [&::-moz-range-thumb]:border-0 [&::-webkit-slider-thumb]:h-10 [&::-webkit-slider-thumb]:w-px [&::-webkit-slider-thumb]:appearance-none",
              fullscreen && "touch-none",
            )}
            min={start}
            max={duration}
            step="any"
            defaultValue={start}
            aria-label={t.player.position}
            onKeyDown={keyToggles}
            onChange={(event) => {
              behind.current = false;
              seek(Number(event.currentTarget.value), playing);
            }}
          />
        </div>
        <div className="flex items-center gap-3.5 max-sm:gap-1">
          <Button
            className="w-15 shrink-0 px-0 max-[26rem]:w-12"
            aria-label={running ? t.player.pause : t.player.play}
            onClick={toggle}
          >
            {running ? (
              <Icon strokeWidth={3} className="size-5">
                <path d="M8 5v14M16 5v14" />
              </Icon>
            ) : (
              <PlaySolid className="size-4" />
            )}
          </Button>
          <Button
            look="glass"
            className={`${CONTROL} shrink`}
            onClick={mistakes.length ? jumpToNextMistake : jumpToFirstNote}
          >
            {mistakes.length ? t.player.nextMistake : t.player.firstNote}
          </Button>
          <span className="me-auto whitespace-nowrap text-dim max-sm:ps-1">
            {live ? (
              time
            ) : (
              <button
                type="button"
                className="px-0.5 py-2 underline decoration-white/45 decoration-dotted underline-offset-4 hover:text-white"
                title={t.player.share}
                onClick={copyLink}
              >
                {time}
              </button>
            )}{" "}
            / {clockTime(duration)}
          </span>
          {/* a live play keeps to its player's speed */}
          {!live && (
            <Button
              look="glass"
              className={`${CONTROL} max-sm:hidden`}
              aria-label={`${t.player.speed} ${rate.toFixed(2)}×`}
              aria-expanded={settings}
              onClick={toggleSettings}
            >
              {rate.toFixed(2)}×
            </Button>
          )}
          <span className="flex items-center gap-2.5 px-2 max-sm:hidden [@media(max-height:30em)]:hidden">
            <Icon strokeWidth={2} className="size-5">
              <path d="M4 10v4h4l5 4V6l-5 4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
            </Icon>
            {volumeSlider("h-6 w-32 min-w-0 flex-none px-1 *:bg-white/10! *:[--thumb:1rem]!")}
          </span>
          <Button
            look="glass"
            className={ICON}
            aria-label={t.player.settings}
            aria-expanded={settings}
            onClick={toggleSettings}
          >
            <Sliders className="size-5" />
          </Button>
          <Button
            look="glass"
            className={ICON}
            aria-label={fullscreen ? t.player.exitFullscreen : t.player.fullscreen}
            onClick={toggleFullscreen}
          >
            <Icon strokeWidth={2} className="size-5">
              <path
                d={
                  fullscreen
                    ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"
                    : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"
                }
              />
            </Icon>
          </Button>
        </div>
        {/* not a popover, which an iPhone's full screen wouldn't turn with the rest */}
        {settings && (
          <section
            className={cx(
              "scroll-thin absolute end-5 bottom-[calc(100%+0.75rem)] flex max-h-[calc(var(--tall)-8rem)] w-[min(24rem,100%-2.5rem)] flex-col gap-4 overflow-y-auto overscroll-contain bg-panel px-5 py-4.5 shadow-2xl",
              !fullscreen && SHEET,
            )}
            aria-label={t.player.settings}
          >
            {!live && (
              <Value label={t.player.speed} value={`${rate.toFixed(2)}×`}>
                <Segments aria-label={t.player.speed} className="flex-nowrap">
                  {SPEEDS.map((speed) => (
                    <Segment
                      key={speed}
                      className={`min-w-0 plate-fill px-0 text-sm ${TALL}`}
                      checked={rate === speed}
                      onChange={() => changeRate(speed)}
                    >
                      {speed}
                    </Segment>
                  ))}
                </Segments>
              </Value>
            )}
            {/* where there's no room for it in the controls */}
            <Value
              label={t.player.musicVolume}
              value={`${Math.round(volume * 100)}%`}
              className="hidden max-sm:grid [@media(max-height:30em)]:grid"
            >
              {volumeSlider(`mx-1.5 ${TALL}`)}
            </Value>
            <Value label={t.player.offset} value={msLabel(offset)}>
              <div className="flex gap-3 px-1">
                <StepButton
                  className={`w-11 ${TALL}`}
                  aria-label={t.player.earlier}
                  onClick={() => changeOffset(offset - OFFSET_STEP)}
                >
                  <Minus />
                </StepButton>
                <Slider
                  className={TALL}
                  value={offset}
                  min={-offsetRange}
                  max={offsetRange}
                  step={1}
                  label={t.player.offset}
                  onChange={(ms) => changeOffset(Math.round(ms))}
                />
                <StepButton
                  className={`w-11 ${TALL}`}
                  aria-label={t.player.later}
                  onClick={() => changeOffset(offset + OFFSET_STEP)}
                >
                  <Plus />
                </StepButton>
              </div>
              <Toggle
                label={t.player.thisChartOnly}
                hint={pinned ? t.player.otherCharts(msLabel(shared)) : t.player.everyChart}
                checked={pinned}
                onChange={pin}
              />
              {offset !== 0 && (
                <Button
                  look="glass"
                  className="mx-1 justify-self-start"
                  onClick={() => changeOffset(0)}
                >
                  {t.player.reset}
                </Button>
              )}
            </Value>
            <Toggle
              label={t.player.hitsound}
              checked={hitSoundsOn}
              onChange={(on) => {
                hitSounds.enabled = on;
                setHitSoundsOn(on);
              }}
            />
            {play && (
              <Toggle
                label={t.player.judgements}
                checked={marked}
                onChange={(on) => {
                  setMarked(on);
                  localStorage.setItem(MARKED_KEY, String(on));
                }}
              />
            )}
          </section>
        )}
      </div>
    </div>
  );
}

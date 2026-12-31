import {
  type CSSProperties,
  type KeyboardEvent as KeyPress,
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
import { COPIED_NOTE, shareLink } from "../share";
import { Slider, Switch } from "./primitives";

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
// seconds behind a live play's frames: drawn MARGIN behind so notes in their judgement windows don't fade as missed,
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
    <div className="chart-player">
      <div className="chart-player-stage" role="status">
        <p className="meta">{error ?? t.player.loading}</p>
        {error && (
          <button type="button" className="btn" onClick={retry}>
            {t.common.retry}
          </button>
        )}
      </div>
    </div>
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
  // when the last link was copied (0 hides the note), it keys the note so each copy replays its animation
  const [copied, setCopied] = useState(0);
  const copiedTimer = useRef(0);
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
      window.clearTimeout(copiedTimer.current);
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
    void shareLink(url.toString()).then((wasCopied) => {
      if (!wasCopied) return;
      setCopied(performance.now());
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(0), COPIED_NOTE);
    });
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
  return (
    <div
      ref={root}
      className="chart-player"
      data-full={fullscreen ? "" : undefined}
      data-idle={idle && running && !settings ? "" : undefined}
      onPointerMove={wake}
      onPointerDown={wake}
    >
      <div className="chart-player-stage">
        {/* Flashlight plays in the dark. a chart's box is dimmed on the canvas, its effects draw the background there */}
        {!(mods & Mod.FL) && !effects && (
          <img
            src={background}
            alt=""
            style={
              chart.dim === undefined
                ? undefined
                : ({ "--brightness": BACKGROUND } as CSSProperties)
            }
          />
        )}
        {/* biome-ignore lint/a11y/useSemanticElements: a canvas can't be a button */}
        <canvas
          ref={canvas}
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
      <div ref={bar} className="player-bar">
        <div ref={timeline} className="player-timeline">
          {marks && (
            <svg
              className="player-marks"
              viewBox="0 0 1000 10"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path className="player-mark-good" d={marks[1]} />
              <path d={marks[0]} />
            </svg>
          )}
          {["player-curve", "player-curve player-played"].map((className) => (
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
          <input
            ref={scrub}
            type="range"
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
        <div className="player-controls">
          <button
            type="button"
            className="btn player-play"
            aria-label={running ? t.player.pause : t.player.play}
            onClick={toggle}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={running ? "M8 5v14M16 5v14" : "M7 4.5v15l12-7.5z"} />
            </svg>
          </button>
          <button
            type="button"
            className="player-text"
            onClick={mistakes.length ? jumpToNextMistake : jumpToFirstNote}
          >
            {mistakes.length ? t.player.nextMistake : t.player.firstNote}
          </button>
          <span className="num player-clock">
            {live ? (
              time
            ) : (
              <button
                type="button"
                className="chart-player-share"
                title={t.player.share}
                onClick={copyLink}
              >
                {time}
                <span className="chart-player-copied" role="status">
                  {copied > 0 && <span key={copied}>{t.player.linkCopied}</span>}
                </span>
              </button>
            )}{" "}
            / {clockTime(duration)}
          </span>
          {/* a live play keeps to its player's speed */}
          {!live && (
            <button
              type="button"
              className="num player-text player-speed"
              aria-label={`${t.player.speed} ${rate.toFixed(2)}×`}
              aria-expanded={settings}
              onClick={toggleSettings}
            >
              {rate.toFixed(2)}×
            </button>
          )}
          <span className="player-volume">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 10v4h4l5 4V6l-5 4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
            </svg>
            <Slider
              className="slider-mini"
              value={volume}
              min={0}
              max={1}
              step={0.01}
              label={t.player.musicVolume}
              onChange={changeVolume}
            />
          </span>
          <button
            type="button"
            className="player-icon"
            aria-label={t.player.settings}
            aria-expanded={settings}
            onClick={toggleSettings}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="10" cy="17" r="2" />
            </svg>
          </button>
          <button
            type="button"
            className="player-icon"
            aria-label={fullscreen ? t.player.exitFullscreen : t.player.fullscreen}
            onClick={toggleFullscreen}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d={
                  fullscreen
                    ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"
                    : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"
                }
              />
            </svg>
          </button>
        </div>
        {settings && (
          <section className="player-settings" aria-label={t.player.settings}>
            {!live && (
              <div className="player-setting">
                <div className="player-setting-head">
                  <span>{t.player.speed}</span>
                  <span className="num">{rate.toFixed(2)}×</span>
                </div>
                <div className="seg">
                  {SPEEDS.map((speed) => (
                    <button
                      key={speed}
                      type="button"
                      className="num seg-option"
                      aria-pressed={rate === speed}
                      onClick={() => changeRate(speed)}
                    >
                      {speed}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {/* on a phone the volume leaves the controls for here */}
            <div className="player-setting player-setting-volume">
              <div className="player-setting-head">
                <span>{t.player.musicVolume}</span>
                <span className="num">{Math.round(volume * 100)}%</span>
              </div>
              <div className="slider-caps">
                <Slider
                  value={volume}
                  min={0}
                  max={1}
                  step={0.01}
                  label={t.player.musicVolume}
                  onChange={changeVolume}
                />
              </div>
            </div>
            <div className="player-setting">
              <div className="player-setting-head">
                <span>{t.player.offset}</span>
                <span className="num">{msLabel(offset)}</span>
              </div>
              <div className="stepper">
                <button
                  type="button"
                  className="step"
                  aria-label={t.player.earlier}
                  onClick={() => changeOffset(offset - OFFSET_STEP)}
                >
                  −
                </button>
                <Slider
                  value={offset}
                  min={-offsetRange}
                  max={offsetRange}
                  step={1}
                  label={t.player.offset}
                  onChange={(ms) => changeOffset(Math.round(ms))}
                />
                <button
                  type="button"
                  className="step"
                  aria-label={t.player.later}
                  onClick={() => changeOffset(offset + OFFSET_STEP)}
                >
                  +
                </button>
              </div>
              <div className="player-setting-switch player-offset-pin">
                <span>
                  {t.player.thisChartOnly}
                  <small className="meta">
                    {pinned ? t.player.otherCharts(msLabel(shared)) : t.player.everyChart}
                  </small>
                </span>
                <Switch checked={pinned} label={t.player.thisChartOnly} onChange={pin} />
              </div>
              {offset !== 0 && (
                <button
                  type="button"
                  className="btn btn-ghost player-reset"
                  onClick={() => changeOffset(0)}
                >
                  {t.player.reset}
                </button>
              )}
            </div>
            <div className="player-setting player-setting-switch">
              <span>{t.player.hitsound}</span>
              <Switch
                checked={hitSoundsOn}
                label={t.player.hitsound}
                onChange={(on) => {
                  hitSounds.enabled = on;
                  setHitSoundsOn(on);
                }}
              />
            </div>
            {play && (
              <div className="player-setting player-setting-switch">
                <span>{t.player.judgements}</span>
                <Switch
                  checked={marked}
                  label={t.player.judgements}
                  onChange={(on) => {
                    setMarked(on);
                    localStorage.setItem(MARKED_KEY, String(on));
                  }}
                />
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

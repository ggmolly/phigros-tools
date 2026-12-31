import type { RefObject } from "react";
import type { Judged, Judgement } from "../coo";
import { useFormat, useT } from "../i18n";
import { spread } from "../metrics";
import { JUDGE_COLORS, type Play } from "../player/render";
import { mistakesOf } from "../replay-play";
import { FROM, GX, GY, heatOf, offsetBins, STEP, touchGrid } from "../touches";
import { TYPES } from "./chart-overview";
import { clockTime, type Watch } from "./chart-player";
import { EMPTY, Stat, signed, TableHead } from "./primitives";

// what a replay's judged play tells besides its score, under its player. the game's result screen shows the same
// numbers (mod/mods/hud.lua): offsets are of the taps and holds hit, in ms, late ones positive

const COLORS: Record<Judgement, string> = { ...JUDGE_COLORS, miss: "#ff5b5b" };
// the game writes them in English in every language
const NAMES: [Judgement, string][] = [
  ["perfect", "Perfect"],
  ["good", "Good"],
  ["bad", "Bad"],
  ["miss", "Miss"],
];
// the judgements a hit with an offset can have
const TIMED = ["perfect", "good", "bad"] as const;

const judgementAt = (ms: number, [perfect, good]: Play["windows"]) =>
  Math.abs(ms) < perfect ? "perfect" : Math.abs(ms) < good ? "good" : "bad";

function Histogram({
  hits,
  windows,
}: {
  hits: Judged["result"]["hits"];
  windows: Play["windows"];
}) {
  const t = useT().analysis;
  // as wide as the bot's, or as the good window when Easy makes it wider
  const start = Math.min(FROM, -Math.round(windows[1]));
  const bins = offsetBins(hits, start);
  const top = Math.max(1, ...bins);
  const reach = Math.min(-start, Math.round(windows[2]));
  const bars = { perfect: "", good: "", bad: "" };
  bins.forEach((hit, i) => {
    const from = start + i * STEP;
    const high = (hit / top) * 100;
    if (high) bars[judgementAt(from + STEP / 2, windows)] += `M${from} 100v${-high}h${STEP}V100z`;
  });
  return (
    <figure>
      <svg
        className="offset-plot"
        viewBox={`${-reach} 0 ${2 * reach} 100`}
        preserveAspectRatio="none"
        role="img"
        aria-label={t.offsets}
      >
        <rect className="offset-window" x={-windows[0]} width={2 * windows[0]} height={100} />
        <path className="offset-zero" d="M0 0V100" />
        {TIMED.map((kind) => (
          <path key={kind} d={bars[kind]} fill={JUDGE_COLORS[kind]} />
        ))}
      </svg>
      <figcaption className="plot-ends">
        <span>
          {t.early} {reach} ms
        </span>
        <span>0</span>
        <span>
          {t.late} {reach} ms
        </span>
      </figcaption>
    </figure>
  );
}

function OverTime({ play, duration }: { play: Play; duration: number }) {
  const t = useT().analysis;
  const [perfect, , bad] = play.windows;
  const dots = { perfect: "", good: "", bad: "" };
  for (const { at, ms, judgement } of play.timing)
    dots[judgement] += `M${at.toFixed(2)} ${ms.toFixed(1)}h0`;
  return (
    <figure>
      <svg
        className="offset-plot"
        viewBox={`0 ${-bad} ${duration} ${2 * bad}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={t.overTime}
      >
        <rect className="offset-window" y={-perfect} width={duration} height={2 * perfect} />
        <path className="offset-zero" d={`M0 0H${duration}`} />
        {TIMED.map((kind) => (
          <path key={kind} className="offset-dots" d={dots[kind]} stroke={JUDGE_COLORS[kind]} />
        ))}
      </svg>
      <span className="offset-side">{t.early}</span>
      <span className="offset-side">{t.late}</span>
      <figcaption className="plot-ends">
        <span>0:00</span>
        <span>{clockTime(duration)}</span>
      </figcaption>
    </figure>
  );
}

function ByKind({ play }: { play: Play }) {
  const t = useT();
  const format = useFormat();
  return (
    <div className="chart-stats-scroll">
      <table className="song-diff-table">
        <TableHead
          names={[
            t.analysis.note,
            ...NAMES.map(([, name]) => name),
            t.analysis.mean,
            t.analysis.deviation,
          ]}
        />
        <tbody>
          {TYPES.map((kind, i) => {
            const judged = [...play.judged].filter(([note]) => note.type === i + 1);
            if (!judged.length) return null;
            const offsets = play.timing.filter((hit) => hit.type === i + 1).map((hit) => hit.ms);
            const { mean, sd } = spread(offsets);
            return (
              <tr key={kind}>
                <td>{t.song.stats[kind]}</td>
                {NAMES.map(([judgement]) => (
                  <td key={judgement} className="num">
                    {format.number(judged.filter(([, by]) => by.judgement === judgement).length)}
                  </td>
                ))}
                <td className="num">{offsets.length ? `${signed(mean, 1)} ms` : EMPTY}</td>
                <td className="num">{offsets.length ? `${sd.toFixed(1)} ms` : EMPTY}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Heatmap({ replay: { header, frames } }: { replay: Judged }) {
  const t = useT().analysis;
  // a path per strength, the cells of row 0 at the bottom
  const paths = new Array<string>(9).fill("");
  heatOf(touchGrid(header, frames)).forEach((heat, cell) => {
    if (heat) paths[heat] += `M${cell % GX} ${GY - 1 - Math.floor(cell / GX)}h1v1h-1z`;
  });
  return (
    <svg
      className="touch-heat"
      style={{ aspectRatio: header.width / header.height }}
      viewBox={`0 0 ${GX} ${GY}`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      role="img"
      aria-label={t.touches}
    >
      {paths.map((path, heat) => path && <path key={path} d={path} opacity={heat / 8} />)}
    </svg>
  );
}

export function ReplayStats({
  replay,
  play,
  duration,
  watch,
}: {
  replay: Judged;
  play: Play;
  duration: number;
  watch: RefObject<Watch | null>;
}) {
  const t = useT();
  const { result } = replay;
  const { mean, sd } = spread(play.timing.map((hit) => hit.ms));
  const mistakes = mistakesOf(play);
  return (
    <div className="replay-stats">
      <section className="panel">
        <h2 className="panel-title">{t.analysis.title}</h2>
        <div className="replay-numbers">
          {NAMES.map(([judgement, name]) => (
            <Stat key={judgement} label={name} value={result[judgement]} />
          ))}
          <Stat label={t.profile.maxCombo} value={result.maxcombo} />
          <Stat label={t.analysis.early} value={result.early} />
          <Stat label={t.analysis.late} value={result.late} />
          {play.timing.length > 0 && (
            <>
              <Stat label={t.analysis.mean} value={signed(mean, 1)} total=" ms" />
              <Stat label={t.analysis.deviation} value={sd.toFixed(1)} total=" ms" />
              <Stat label={t.analysis.unstable} value={(10 * sd).toFixed(1)} />
            </>
          )}
        </div>
      </section>
      {play.timing.length > 0 && (
        <>
          <section className="panel">
            <h2 className="panel-title">{t.analysis.offsets}</h2>
            <Histogram hits={result.hits} windows={play.windows} />
          </section>
          <section className="panel">
            <h2 className="panel-title">{t.analysis.overTime}</h2>
            <OverTime play={play} duration={duration} />
          </section>
        </>
      )}
      <section className="panel">
        <h2 className="panel-title">{t.analysis.touches}</h2>
        <Heatmap replay={replay} />
      </section>
      <section className="panel">
        <h2 className="panel-title">{t.analysis.byKind}</h2>
        <ByKind play={play} />
      </section>
      {mistakes.length > 0 && (
        <section className="panel">
          <h2 className="panel-title">{t.analysis.mistakes}</h2>
          <div className="mistakes">
            {mistakes.map(({ at, judgements }) => (
              <button
                key={at}
                type="button"
                className="btn btn-ghost"
                onClick={() => watch.current!(at)}
              >
                <span className="num">{clockTime(at)}</span>
                {NAMES.map(([kind, name]) => {
                  const count = judgements.filter((judgement) => judgement === kind).length;
                  return (
                    count > 0 && (
                      <small key={kind} style={{ color: COLORS[kind] }}>
                        {count} {name}
                      </small>
                    )
                  );
                })}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

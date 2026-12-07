import { Link } from "@tanstack/react-router";
import {
  type CatalogSong,
  CUSTOM_LEVELS,
  type CustomSong,
  customLevels,
  customParams,
  isCustom,
} from "../catalog";
import { bpmRange, type ChartStats } from "../chartStats";
import { useFormat, useT } from "../i18n";
import type { Messages } from "../i18n/messages";
import { LEVELS, type LevelName } from "../modules";
import { playLink } from "../rooms";
import { Difficulty, EMPTY } from "./primitives";

export function mmss(totalSeconds: number) {
  const seconds = Math.round(totalSeconds);
  const ss = String(seconds % 60).padStart(2, "0");
  if (seconds < 3600) return `${Math.floor(seconds / 60)}:${ss}`;
  return `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${ss}`;
}

const TYPES = ["tap", "drag", "hold", "flick"] as const;
// taps are the bulk of most charts, so a chart stands out by its share of other types
// (thresholds tuned on the catalog)
const STANDS_OUT = { drag: 0.35, hold: 0.3, flick: 0.15 };

function character(stats: ChartStats) {
  const share = (type: (typeof TYPES)[number]) => stats[type] / stats.notes;
  const standing = (["drag", "hold", "flick"] as const)
    .filter((type) => share(type) >= STANDS_OUT[type])
    .sort((a, b) => share(b) / STANDS_OUT[b] - share(a) / STANDS_OUT[a]);
  const main: (typeof TYPES)[number] | "mixed" = standing.length
    ? standing[0]!
    : share("tap") >= 0.75
      ? "tap"
      : "mixed";
  return { type: main, percent: main === "mixed" ? 0 : Math.round(share(main) * 100) };
}

type Chart = {
  level: string;
  // the constant, or a custom chapter's level ("?" for SP)
  constant: string;
  charter: string | null;
  stats: ChartStats | null;
};

// stats by LEVELS, or by CUSTOM_LEVELS for a custom song
export function chartsOf(
  song: CatalogSong | CustomSong,
  stats: (ChartStats | null)[] | null,
): Chart[] {
  if (isCustom(song))
    return customLevels(song).map((level) => {
      const index = CUSTOM_LEVELS.indexOf(level as (typeof CUSTOM_LEVELS)[number]);
      return {
        level,
        constant: String(song.constants[index] ?? "?"),
        charter: (index < LEVELS.length ? song.charters[index] : song.sp) ?? null,
        stats: stats?.[index] ?? null,
      };
    });
  return LEVELS.flatMap((level, index) =>
    song.constants[index] == null
      ? []
      : [
          {
            level,
            constant: song.constants[index]!.toFixed(1),
            charter: song.charters[index] ?? null,
            stats: stats?.[index] ?? null,
          },
        ],
  );
}

// a custom song is only previewed: the game's links play its own songs, and only those have leaderboards
export function ChartGlance({ song, charts }: { song: CatalogSong | CustomSong; charts: Chart[] }) {
  const t = useT();
  const format = useFormat();
  const custom = isCustom(song);
  return (
    <section className="chart-glance" aria-label={t.tabs.charts}>
      {charts.map(({ level, constant, charter, stats }) => {
        const trait = stats && character(stats);
        return (
          <div key={level} className={`panel glance-card level-${level.toLowerCase()}`}>
            <span className="glance-head">
              <Difficulty level={level} />
              {!custom && (
                <a href={playLink(song.id, level)} className="link-button">
                  {t.song.playInGame}
                </a>
              )}
            </span>
            <span className="glance-constant">{constant}</span>
            <span className="meta">{custom ? t.song.chartLevel : t.song.chartConstant}</span>
            {trait && (
              <strong>
                {trait.type === "mixed" ? t.song.mixed : t.song.heavy[trait.type](trait.percent)}
              </strong>
            )}
            {charter && <span>{charter}</span>}
            {stats && (
              <span className="meta">
                {t.song.notesLine(
                  format.number(stats.notes),
                  format.number(stats.avgNps, { maximumFractionDigits: 1 }),
                )}
              </span>
            )}
            <span className="chart-links">
              {custom ? (
                <Link
                  to="/charts/custom/$chapter/$song/play/$level"
                  params={{ ...customParams(song), level }}
                  className="link-button"
                >
                  {t.song.preview}
                </Link>
              ) : (
                <>
                  <Link
                    to="/charts/$id/play/$level"
                    params={{ id: song.id, level: level as LevelName }}
                    className="link-button"
                  >
                    {t.song.preview}
                  </Link>
                  <Link
                    to="/charts/$id/plays/$level"
                    params={{ id: song.id, level: level as LevelName }}
                    className="link-button"
                  >
                    {t.tabs.leaderboard}
                  </Link>
                </>
              )}
            </span>
          </div>
        );
      })}
    </section>
  );
}

// every field comes from the chart files (scripts/chart-stats.ts)
const STAT_ROWS: [
  keyof Messages["song"]["stats"],
  (s: ChartStats, t: Messages) => string,
  boolean?,
][] = [
  ["notes", (s) => String(s.notes)],
  ["tap", (s) => String(s.tap)],
  ["drag", (s) => String(s.drag)],
  ["hold", (s) => String(s.hold)],
  ["flick", (s) => String(s.flick)],
  ["length", (s) => mmss(s.lengthSec)],
  ["bpm", bpmRange],
  ["avgDensity", (s) => `${s.avgNps.toFixed(1)}/s`, true],
  ["peakDensity", (s) => `${s.peakNps}/s`, true],
  ["longestGap", (s) => `${s.longestGapSec.toFixed(1)}s`, true],
  [
    "holdTime",
    (s) =>
      `${mmss(s.holdSec)} (${s.lengthSec > 0 ? Math.round((s.holdSec / s.lengthSec) * 100) : 0}%)`,
    true,
  ],
  ["chords", (s) => String(s.chordCount), true],
  [
    "largestChord",
    (s, t) => (s.maxChord === 1 ? t.song.chordOne : t.song.chordMany)(s.maxChord),
    true,
  ],
  ["notesPerLine", (s) => (s.notes / s.lines).toFixed(1), true],
  ["judgeLines", (s) => String(s.lines), true],
  ["aboveBelow", (s) => `${s.above} / ${s.below}`, true],
  ["speedChanges", (s) => String(s.speedChanges), true],
  ["scrollSpeed", (s) => `${s.speedMin}×–${s.speedMax}×`, true],
  ["motionEvents", (s) => String(s.motionEvents), true],
];
const GROUP_STARTS = new Set(["length", "chords", "notesPerLine"]);

export function ChartStatsPanel({ charts }: { charts: Chart[] }) {
  const t = useT();
  if (!charts.some((chart) => chart.stats)) return null;
  return (
    <section className="panel chart-stats">
      <div className="panel-head">
        <h2 className="panel-title">{t.song.chartStats}</h2>
      </div>
      <div className="chart-stats-scroll">
        <table className="song-diff-table">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">{t.song.metric}</span>
              </th>
              {charts.map(({ level }) => (
                <th key={level} scope="col">
                  <Difficulty level={level} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {STAT_ROWS.map(([key, format, help]) => (
              <tr key={key} className={GROUP_STARTS.has(key) ? "row-group" : undefined}>
                <td className="meta">
                  {t.song.stats[key]}
                  {help && (
                    <abbr
                      className="stat-help"
                      title={t.song.help[key as keyof Messages["song"]["help"]]}
                    >
                      ?
                    </abbr>
                  )}
                </td>
                {charts.map(({ level, stats }) => (
                  <td key={level} className="num">
                    {stats ? format(stats, t) : EMPTY}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

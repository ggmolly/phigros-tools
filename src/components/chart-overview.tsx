import { Link } from "@tanstack/react-router";
import type { CatalogSong } from "../catalog";
import type { ChartStats } from "../chartStats";
import { useFormat, useT } from "../i18n";
import { LEVELS, type LevelName } from "../modules";
import { playLink } from "../rooms";
import { Difficulty } from "./primitives";

export function mmss(totalSeconds: number) {
  const seconds = Math.round(totalSeconds);
  const ss = String(seconds % 60).padStart(2, "0");
  if (seconds < 3600) return `${Math.floor(seconds / 60)}:${ss}`;
  return `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${ss}`;
}

const TYPES = ["tap", "drag", "hold", "flick"] as const;
// taps are most charts' bulk, so a chart stands out by its share of the other types (thresholds picked on the catalog)
const STANDS_OUT = { drag: 0.35, hold: 0.3, flick: 0.15 };

/** The note type a chart is built around, or "mixed", with that type's share of its notes. */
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
  level: LevelName;
  constant: number;
  charter: string | null;
  stats: ChartStats | null;
};

/** The song's charts in EZ to AT order, each with its stats when the game's chart file was read. */
export function chartsOf(song: CatalogSong, stats: (ChartStats | null)[] | null): Chart[] {
  return LEVELS.flatMap((level, index) =>
    song.constants[index] == null
      ? []
      : [
          {
            level,
            constant: song.constants[index]!,
            charter: song.charters[index] ?? null,
            stats: stats?.[index] ?? null,
          },
        ],
  );
}

/** One card per chart: its constant, what it's built around, its charter and its pages. */
export function ChartGlance({ id, charts }: { id: string; charts: Chart[] }) {
  const t = useT();
  const format = useFormat();
  return (
    <section className="chart-glance" aria-label={t.tabs.charts}>
      {charts.map(({ level, constant, charter, stats }) => {
        const trait = stats && character(stats);
        return (
          <div key={level} className={`panel glance-card level-${level.toLowerCase()}`}>
            <span className="glance-head">
              <Difficulty level={level} />
              <a href={playLink(id, level)} className="link-button">
                {t.song.playInGame}
              </a>
            </span>
            <span className="glance-constant">{constant.toFixed(1)}</span>
            <span className="meta">{t.song.chartConstant}</span>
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
              <Link to="/charts/$id/play/$level" params={{ id, level }} className="link-button">
                {t.song.preview}
              </Link>
              <Link to="/charts/$id/plays/$level" params={{ id, level }} className="link-button">
                {t.tabs.leaderboard}
              </Link>
            </span>
          </div>
        );
      })}
    </section>
  );
}

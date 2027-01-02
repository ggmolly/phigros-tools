import { Graph, GraphLine, GraphTip } from "judgeline";
import { useFormat, useT } from "../i18n";
import type { PlayerProfile } from "../plays";
import { Note, signed } from "./primitives";

const MIN_SPAN = 0.1;

const DAY: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" };

export function RksTrend({ history }: { history: PlayerProfile["history"] }) {
  const t = useT();
  const format = useFormat();
  if (!history.length) return null;
  // a first day alone is a flat line
  const days = history.length === 1 ? [...history, ...history] : history;
  const values = days.map((day) => day.rks);
  const min = Math.min(...values);
  const max = Math.max(...values);
  // the line spans at least 0.1 RKS, centered, so a tiny change stays small, with some room over and under it
  const half = Math.max(max - min, MIN_SPAN) * 0.6;
  const middle = (min + max) / 2;
  const [before, now] = history.slice(-2);
  // compare rounded values, so two that display the same show no change
  const shown = (rks: number) => Number(rks.toFixed(3));
  return (
    <div className="ms-auto w-full self-end md:w-[min(20rem,40%)]">
      <Graph
        low={middle - half}
        high={middle + half}
        count={days.length}
        aria-label={t.history.trend(
          history.length,
          values[0]!.toFixed(3),
          values.at(-1)!.toFixed(3),
        )}
        className="h-14 touch-pan-y"
      >
        <div className="absolute inset-0 animate-uncover">
          <GraphLine values={values} area />
        </div>
        <GraphTip className="top-0 grid whitespace-nowrap">
          {(index) => (
            <>
              <span className="text-dim">{format.date(days[index]!.day, DAY)}</span>
              <span>RKS {days[index]!.rks.toFixed(3)}</span>
              <span>#{format.number(days[index]!.rank)}</span>
            </>
          )}
        </GraphTip>
      </Graph>
      {now && (
        <Note className="mt-1.5 text-end">
          {t.profile.recap(
            signed(shown(now.rks) - shown(before!.rks), 3),
            format.date(before!.day, DAY),
            now.rank === before!.rank
              ? undefined
              : [format.number(before!.rank), format.number(now.rank)],
          )}
        </Note>
      )}
    </div>
  );
}

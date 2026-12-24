import { type CSSProperties, useEffect, useEffectEvent, useState } from "react";
import {
  curve,
  fetchRows,
  format,
  metricsOf,
  type Point,
  type Row,
  type Run,
  ticks,
} from "../chartreux";

// a run ticked in the list, drawn in its own ink
export type Ticked = Run & { ink: string; live: boolean };

const inked = (ink: string) => ({ "--ink": ink }) as CSSProperties;

// what each run measured of a part. a live one is asked again from its last step known when its log grows
function useRows(runs: Ticked[], part: string) {
  const [known, setKnown] = useState<Record<string, Row[]>>({});
  const ask = useEffectEvent(async ({ name, live }: Ticked) => {
    const key = `${part}/${name}`;
    if (known[key] && !live) return;
    const after = known[key]?.at(-1)?.step ?? 0;
    const rows = await fetchRows(name, part, after);
    setKnown((now) => ({
      ...now,
      [key]: [...(now[key] ?? []).filter((row) => row.step < after), ...rows],
    }));
  });
  const moved = runs.map((run) => `${run.name} ${run.at}`).join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `moved` and `part` say when to ask, not what
  useEffect(() => {
    for (const run of runs) ask(run).catch(() => undefined);
  }, [moved, part]);
  return runs.map((run) => known[`${part}/${run.name}`]);
}

// the game's hit effect, played once by CSS when it's mounted
const Hit = () => (
  <svg viewBox="-250 -250 500 500" aria-hidden="true">
    <rect x="-90" y="-90" width="180" height="180" />
    <path d="M0-108 108 0 0 108-108 0Z" />
    <circle r="74" pathLength="4" />
    <circle className="core" r="40" />
    {[20, 130, 215, 300].map((turn) => (
      <g key={turn} transform={`rotate(${turn})`}>
        <circle className="spark" r="12" />
      </g>
    ))}
  </svg>
);

// `notes` are the points the replay hits, few enough to tell apart
interface Curve {
  run: Ticked;
  points: Point[];
  notes: Point[];
}

function Metric({
  name,
  share,
  curves,
  real,
  end,
  cursor,
  mode,
  open,
  onOpen,
  onCursor,
}: {
  name: string;
  share: boolean;
  curves: Curve[];
  real?: number;
  end: number;
  cursor: number;
  mode?: "live" | "replay";
  open: boolean;
  onOpen: () => void;
  onCursor: (step?: number) => void;
}) {
  // the start of a run would flatten what follows, so it may leave the plot
  const late = curves.flatMap(({ points }) =>
    points.filter((point) => point.step * 5 >= points.at(-1)!.step).map((point) => point.mean),
  );
  if (real !== undefined) late.push(real);
  const [low, high] = [Math.min(...late), Math.max(...late)];
  const room = (high - low) * 0.1 || Math.abs(high) * 0.1 || 1;
  const x = (step: number) => (100 * step) / end;
  const y = (value: number) => (100 * (high + room - value)) / (high - low + 2 * room);
  const passed = (points: Point[]) => points.findLast((point) => point.step <= cursor);

  return (
    <section className={open ? "metric open" : "metric closed"}>
      <h2>{name}</h2>
      {open && (
        <p className="count">
          {Math.round(cursor).toLocaleString("en")}
          <small>steps</small>
        </p>
      )}
      <div className="plot">
        {ticks(low - room, high + room, 4).map((value) => (
          <i key={value} className="rule" style={{ top: `${y(value)}%` }}>
            <small>{format(value, share)}</small>
          </i>
        ))}
        {ticks(1, end, 5).map((step) => (
          <i key={step} className="at" style={{ left: `${x(step)}%` }}>
            <small>{format(step)}</small>
          </i>
        ))}
        {real !== undefined && (
          <i className="rule real" style={{ top: `${y(real)}%` }}>
            <small>official charts {format(real, share)}</small>
          </i>
        )}
        <svg className="curves" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {curves.map(({ run, points }) => (
            <g key={run.name} style={inked(run.ink)}>
              <polygon
                points={[
                  ...points.map((point) => `${x(point.step)},${y(point.high)}`),
                  ...points.toReversed().map((point) => `${x(point.step)},${y(point.low)}`),
                ].join(" ")}
              />
              <polyline points={points.map((p) => `${x(p.step)},${y(p.mean)}`).join(" ")} />
            </g>
          ))}
        </svg>
        <svg className="notes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {curves.map(({ run, notes }) => (
            <path
              key={run.name}
              style={inked(run.ink)}
              d={notes.map((note) => `M${x(note.step)} ${y(note.mean) - 2.5}v5`).join("")}
            />
          ))}
        </svg>
        <i className="line" />
        {curves.map(({ run, points, notes }) => {
          const at = passed(points);
          const hit = mode === "replay" && passed(notes);
          const place = (point: Point) => ({
            left: `${x(point.step)}%`,
            top: `${y(point.mean)}%`,
          });
          return (
            at && (
              <div key={run.name} style={inked(run.ink)}>
                <i className="mark" style={place(at)} />
                {hit && (
                  <i key={hit.step} className="hit" style={place(hit)}>
                    <Hit />
                  </i>
                )}
              </div>
            )
          );
        })}
      </div>
      <ul className="stats">
        {curves.map(({ run, points }) => {
          const at = passed(points);
          return (
            <li key={run.name} style={inked(run.ink)}>
              <b>{at ? format(at.mean, share) : "–"}</b>
              <small>{run.name}</small>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        aria-label={name}
        aria-expanded={open}
        onClick={onOpen}
        onPointerMove={({ nativeEvent, currentTarget }) =>
          open && onCursor(Math.max(0, (end * nativeEvent.offsetX) / currentTarget.clientWidth))
        }
        onPointerLeave={() => onCursor()}
      />
    </section>
  );
}

const SLICES = 160;
const NOTES = 30;
const REPLAY = 9000;

// the metrics of a part side by side as the game's chapters, one of them open. the judgement line stands where the
// live run is, or at the last step, follows the pointer, or replays the training from its start
export function Metrics({
  runs,
  part,
  open,
  onOpen,
}: {
  runs: Ticked[];
  part: string;
  open?: string;
  onOpen: (name: string) => void;
}) {
  const rows = useRows(runs, part);
  const real = useRows(part === "charts" ? runs : [], "real");
  const [pointed, setPointed] = useState<number>();
  const [replayed, setReplayed] = useState<number>();
  const live = runs.filter((run) => run.live);
  const latest = Math.max(0, ...(live.length ? live : runs).map((run) => run.step));
  // with some room after the last step
  const end = 1.03 * Math.max(1, ...runs.map((run) => (run.live ? run.steps : run.step)));
  const playing = replayed !== undefined;

  useEffect(() => {
    if (!playing) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function next(now) {
      const step = ((now - start) / REPLAY) * latest;
      setReplayed(step < latest ? step : undefined);
      frame = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, latest]);

  const names = metricsOf(rows.flatMap((each) => each?.slice(-200) ?? []));
  const shown = names.includes(open!) ? open : names[0];
  const cursor = replayed ?? pointed ?? latest;
  const mode = playing ? "replay" : live.length && pointed === undefined ? "live" : undefined;
  return (
    <>
      <div
        className="metrics"
        style={{ "--x": `${(100 * cursor) / end}%` } as CSSProperties}
        data-mode={mode}
        onWheel={(event) => event.currentTarget.scrollBy({ left: event.deltaY })}
      >
        {names.map((name) => (
          <Metric
            key={name}
            name={name}
            share={/accuracy|share|F1|precision|recall/.test(part + name)}
            curves={runs.flatMap((run, i) => {
              const measured = rows[i]?.filter((row) => name in row) ?? [];
              if (!measured.length) return [];
              const points = curve(measured, name, end / SLICES);
              const apart = Math.ceil(points.length / NOTES);
              return {
                run,
                points,
                notes: points.filter((_, index) => index % apart === 0),
              };
            })}
            real={real.findLast((each) => each?.length)?.at(-1)?.[name]}
            end={end}
            cursor={cursor}
            mode={mode}
            open={name === shown}
            onOpen={() => onOpen(name)}
            onCursor={setPointed}
          />
        ))}
        {!names.length && rows.every(Boolean) && (
          <p className="empty">
            {runs.length ? "None of the ticked runs measured this" : "Tick a run to draw it"}
          </p>
        )}
      </div>
      <button
        type="button"
        className="play"
        aria-label={playing ? "Stop the replay" : "Replay the training"}
        onClick={() => setReplayed(playing ? undefined : 0)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={playing ? "M8 5v14M16 5v14" : "M7 4.5 19.5 12 7 19.5Z"} />
        </svg>
      </button>
    </>
  );
}

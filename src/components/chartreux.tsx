import { cx, Empty, Icon, SideButton, Stat, StatLabel, Stats, StatValue } from "judgeline";
import { type CSSProperties, Fragment, useEffect, useEffectEvent, useState } from "react";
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

// the game's hit effect, played once by styles/chartreux.css when it's mounted
const Hit = ({ className }: { className: string }) => (
  <svg
    viewBox="-250 -250 500 500"
    aria-hidden="true"
    className={cx("hit absolute max-w-none", className)}
  >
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

const LABEL = "absolute whitespace-nowrap text-white/50 text-xs lg:upright";
const RULE = "absolute inset-x-0 border-t";
const RULE_LABEL = `${LABEL} bottom-0.5 left-5`;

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
  const replayed = mode === "replay";

  return (
    <section
      className={cx(
        "flex lg:transition-[flex,background-color] lg:duration-600 lg:ease-enter",
        open
          ? "relative z-1 h-[clamp(18rem,80dvh,27rem)] flex-col overflow-clip bg-linear-to-r from-[#161c2f] to-[#1b1828] shadow-black/35 shadow-lg lg:sticky lg:inset-x-0 lg:h-auto lg:shrink-0 lg:grow-7 lg:basis-(--open)"
          : "relative min-h-13 items-center justify-between gap-4 bg-black/50 px-5 py-2 hover:bg-black/40 max-lg:slanted lg:shrink-0 lg:grow lg:basis-15 lg:flex-col lg:items-stretch lg:overflow-clip lg:p-0",
      )}
    >
      <h2
        className={cx(
          "font-light",
          open
            ? "absolute end-7 top-5.5 max-w-[calc(100%-11.5rem)] animate-[fade_0.6s] text-end text-[clamp(1.4rem,4.5cqw,2.2rem)] leading-none lg:upright"
            : "text-lg max-lg:upright lg:absolute lg:bottom-5 lg:left-3.5 lg:rotate-180 lg:whitespace-nowrap lg:text-2xl lg:leading-none lg:[writing-mode:vertical-rl]",
        )}
      >
        {name}
      </h2>
      {open && (
        <p className="absolute start-6.5 top-5 animate-[fade_0.6s] font-hud text-[2.4rem] leading-none lg:upright">
          {Math.round(cursor).toLocaleString("en")}
          <small className="block font-sans text-base text-dim leading-tight">steps</small>
        </p>
      )}
      <div className={cx("relative flex-1", open ? "mt-24" : "mt-24 mb-30 max-lg:hidden")}>
        {open && (
          <>
            {ticks(low - room, high + room, 4).map((value) => (
              <div
                key={value}
                className={cx(RULE, "border-white/10")}
                style={{ top: `${y(value)}%` }}
              >
                <small className={RULE_LABEL}>{format(value, share)}</small>
              </div>
            ))}
            {ticks(1, end, 5).map((step) => (
              <div
                key={step}
                className="absolute -top-24 -bottom-5.5 border-white/7 border-l"
                style={{ left: `${x(step)}%` }}
              >
                <small className={cx(LABEL, "right-2 bottom-0")}>{format(step)}</small>
              </div>
            ))}
            {real !== undefined && (
              <div
                className={cx(RULE, "border-white border-dashed")}
                style={{ top: `${y(real)}%` }}
              >
                <small className={RULE_LABEL}>official charts {format(real, share)}</small>
              </div>
            )}
          </>
        )}
        <svg
          className={cx(
            "absolute size-full",
            !open && "opacity-40",
            replayed && "[clip-path:inset(0_calc(100%-var(--x))_0_0)]",
          )}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {curves.map(({ run, points }) => (
            <g key={run.name} style={{ color: run.ink }}>
              <polygon
                className="fill-current opacity-16"
                points={[
                  ...points.map((point) => `${x(point.step)},${y(point.high)}`),
                  ...points.toReversed().map((point) => `${x(point.step)},${y(point.low)}`),
                ].join(" ")}
              />
              <polyline
                className="fill-none stroke-2 stroke-current"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                points={points.map((p) => `${x(p.step)},${y(p.mean)}`).join(" ")}
              />
            </g>
          ))}
        </svg>
        {open && replayed && (
          <svg
            className="absolute size-full [clip-path:inset(0_0_0_var(--x))]"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {curves.map(({ run, notes }) => (
              <path
                key={run.name}
                className="stroke-4"
                stroke={run.ink}
                vectorEffect="non-scaling-stroke"
                d={notes.map((note) => `M${x(note.step)} ${y(note.mean) - 2.5}v5`).join("")}
              />
            ))}
          </svg>
        )}
        {open && (
          <i
            className={cx(
              "absolute -top-24 -bottom-5.5 left-[calc(var(--x)-1px)] w-0.5",
              mode ? "bg-perfect shadow-[0_0_0.9rem_0.1rem] shadow-perfect/55" : "bg-white",
            )}
          />
        )}
        {curves.map(({ run, points, notes }) => {
          const at = passed(points);
          const hit = replayed && passed(notes);
          const place = (point: Point) => ({
            left: `${x(point.step)}%`,
            top: `${y(point.mean)}%`,
          });
          return (
            at && (
              <Fragment key={run.name}>
                <i
                  className="absolute -m-1.25 size-2.5 transform-[rotate(45deg)] lg:transform-[skewX(14deg)_rotate(45deg)]"
                  style={{ ...place(at), backgroundColor: run.ink }}
                />
                {hit && (
                  <i key={hit.step} className="absolute lg:upright" style={place(hit)}>
                    <Hit className={open ? "-m-28 size-56" : "-m-12 size-24"} />
                  </i>
                )}
              </Fragment>
            )
          );
        })}
      </div>
      {/* as wide as its panel ends up, so it doesn't wrap again while that opens */}
      <Stats
        className={
          open
            ? "animate-[fade_0.6s] gap-x-7 gap-y-1 px-6.5 pt-8 pb-4 lg:w-(--open)"
            : "justify-end gap-x-3.5 gap-y-0 lg:absolute lg:inset-x-0 lg:top-5 lg:flex-col"
        }
      >
        {curves.map(({ run, points }) => {
          const at = passed(points);
          return (
            <Stat
              key={run.name}
              className={cx("plate-clear min-w-0 flex-none p-0", open ? "lg:upright" : "upright")}
              style={{ color: run.ink }}
            >
              <StatLabel className={open ? "text-current text-sm" : "hidden"}>{run.name}</StatLabel>
              <StatValue className={open ? "text-[1.7rem] text-white" : undefined}>
                {at ? format(at.mean, share) : "–"}
              </StatValue>
            </Stat>
          );
        })}
      </Stats>
      <button
        type="button"
        className="absolute inset-0 -outline-offset-3!"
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

// the metrics of a part side by side as the game's chapters, one of them open. the judgment line stands where the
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
        // more of them than fit go on under the edge of the screen
        className="@container flex flex-col gap-2 [--open:max(60cqw,24rem)] lg:-ms-8 lg:-me-120 lg:min-w-0 lg:flex-row lg:gap-3 lg:overflow-x-auto lg:ps-8 lg:pe-120 lg:[scrollbar-width:none]"
        style={{ "--x": `${(100 * cursor) / end}%` } as CSSProperties}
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
          <Empty className="m-auto font-light text-2xl lg:upright">
            {runs.length ? "None of the ticked runs measured this" : "Tick a run to draw it"}
          </Empty>
        )}
      </div>
      {/* it goes on past the edge of the screen */}
      <SideButton
        className="fixed -right-8 bottom-4 z-2 h-16 w-36 justify-items-start ps-9 lg:upright lg:absolute lg:right-auto lg:bottom-6 lg:left-[calc(100%+1.5rem)] lg:h-23 lg:w-80 lg:ps-12"
        aria-label={playing ? "Stop the replay" : "Replay the training"}
        onClick={() => setReplayed(playing ? undefined : 0)}
      >
        <Icon strokeLinejoin="miter" strokeLinecap="butt">
          <path d={playing ? "M8 5v14M16 5v14" : "M7 4.5 19.5 12 7 19.5Z"} />
        </Icon>
      </SideButton>
    </>
  );
}

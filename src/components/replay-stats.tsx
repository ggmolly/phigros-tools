import {
  Button,
  LongTable,
  Stat,
  StatLabel,
  Stats,
  StatValue,
  TableCell,
  TableRow,
} from "judgeline";
import type { ReactNode, RefObject } from "react";
import type { Judged, Judgement } from "../coo";
import { useFormat, useT } from "../i18n";
import { spread } from "../metrics";
import { JUDGE_COLORS, type Play } from "../player/render";
import { mistakesOf } from "../replay-play";
import { FROM, GX, GY, heatOf, offsetBins, STEP, touchGrid } from "../touches";
import { TYPES } from "./chart-overview";
import { clockTime, type Watch } from "./chart-player";
import { EMPTY, Scroll, Section, signed, TableHead } from "./primitives";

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
// the judgments a hit with an offset can have
const TIMED = ["perfect", "good", "bad"] as const;

const PLOT = "h-48 w-full bg-black/35";
const ZERO = "stroke-white/50 [vector-effect:non-scaling-stroke]";
const SIDE = "absolute start-2 text-dim text-sm";

function PlotEnds({ children }: { children: ReactNode }) {
  return (
    <figcaption className="mt-1 flex justify-between gap-0.5 text-dim text-sm">
      {children}
    </figcaption>
  );
}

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
        className={PLOT}
        viewBox={`${-reach} 0 ${2 * reach} 100`}
        preserveAspectRatio="none"
        role="img"
        aria-label={t.offsets}
      >
        <rect className="fill-white/7" x={-windows[0]} width={2 * windows[0]} height={100} />
        <path className={ZERO} d="M0 0V100" />
        {TIMED.map((kind) => (
          <path key={kind} d={bars[kind]} fill={JUDGE_COLORS[kind]} />
        ))}
      </svg>
      <PlotEnds>
        <span>
          {t.early} {reach} ms
        </span>
        <span>0</span>
        <span>
          {t.late} {reach} ms
        </span>
      </PlotEnds>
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
    <figure className="relative">
      <svg
        className={PLOT}
        viewBox={`0 ${-bad} ${duration} ${2 * bad}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={t.overTime}
      >
        <rect className="fill-white/7" y={-perfect} width={duration} height={2 * perfect} />
        <path className={ZERO} d={`M0 0H${duration}`} />
        {TIMED.map((kind) => (
          <path
            key={kind}
            className="stroke-3 [stroke-linecap:round] [vector-effect:non-scaling-stroke]"
            d={dots[kind]}
            stroke={JUDGE_COLORS[kind]}
          />
        ))}
      </svg>
      <span className={`${SIDE} top-1`}>{t.early}</span>
      <span className={`${SIDE} top-42`}>{t.late}</span>
      <PlotEnds>
        <span>0:00</span>
        <span>{clockTime(duration)}</span>
      </PlotEnds>
    </figure>
  );
}

function ByKind({ play }: { play: Play }) {
  const t = useT();
  const format = useFormat();
  return (
    <Scroll aria-label={t.analysis.byKind}>
      <LongTable>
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
              <TableRow key={kind}>
                <TableCell>{t.song.stats[kind]}</TableCell>
                {NAMES.map(([judgement]) => (
                  <TableCell key={judgement}>
                    {format.number(judged.filter(([, by]) => by.judgement === judgement).length)}
                  </TableCell>
                ))}
                <TableCell>{offsets.length ? `${signed(mean, 1)} ms` : EMPTY}</TableCell>
                <TableCell>{offsets.length ? `${sd.toFixed(1)} ms` : EMPTY}</TableCell>
              </TableRow>
            );
          })}
        </tbody>
      </LongTable>
    </Scroll>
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
      className="w-full bg-black/35 fill-glow"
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
  const format = useFormat();
  const { result } = replay;
  const { mean, sd } = spread(play.timing.map((hit) => hit.ms));
  const mistakes = mistakesOf(play);
  const numbers = [
    ...NAMES.map(([judgement, name]) => [name, result[judgement]] as const),
    [t.profile.maxCombo, result.maxcombo],
    [t.analysis.early, result.early],
    [t.analysis.late, result.late],
  ] as const;
  const offsets = [
    [t.analysis.mean, signed(mean, 1), " ms"],
    [t.analysis.deviation, sd.toFixed(1), " ms"],
    [t.analysis.unstable, (10 * sd).toFixed(1), ""],
  ] as const;
  return (
    <div className="mt-4.5 grid gap-4.5 lg:grid-cols-2 [&>:first-child]:col-span-full [&>:last-child:nth-child(even)]:col-span-full">
      <Section title={t.analysis.title}>
        <Stats className="grid! grid-cols-2 px-1.5 sm:grid-cols-5">
          {numbers.map(([label, value]) => (
            <Stat key={label}>
              <StatLabel>{label}</StatLabel>
              <StatValue className="text-3xl">{format.number(value)}</StatValue>
            </Stat>
          ))}
          {play.timing.length > 0 &&
            offsets.map(([label, value, unit]) => (
              <Stat key={label}>
                <StatLabel>{label}</StatLabel>
                <StatValue className="text-3xl">
                  {value}
                  <span className="text-base">{unit}</span>
                </StatValue>
              </Stat>
            ))}
        </Stats>
      </Section>
      {play.timing.length > 0 && (
        <>
          <Section title={t.analysis.offsets}>
            <Histogram hits={result.hits} windows={play.windows} />
          </Section>
          <Section title={t.analysis.overTime}>
            <OverTime play={play} duration={duration} />
          </Section>
        </>
      )}
      <Section title={t.analysis.touches}>
        <Heatmap replay={replay} />
      </Section>
      <Section title={t.analysis.byKind}>
        <ByKind play={play} />
      </Section>
      {mistakes.length > 0 && (
        <Section title={t.analysis.mistakes}>
          <div className="flex flex-wrap gap-2 px-1">
            {mistakes.map(({ at, judgements }) => (
              // it stays dark under the pointer: the judgments' colors can't be read on white
              <Button
                key={at}
                look="glass"
                className="hover:plate-line! hover:text-white!"
                onClick={() => watch.current!(at)}
              >
                {clockTime(at)}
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
              </Button>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

import { Link } from "@tanstack/react-router";
import {
  Bar,
  Choice,
  ChoiceGroup,
  cx,
  FieldLabel,
  Input,
  Minus,
  Plus,
  Stat,
  StatLabel,
  Stats,
  StatValue,
  StepButton,
} from "judgeline";
import { catalogSong } from "../../catalog";
import { useT } from "../../i18n";
import { type ChartMetric, projectAccuracy, type RankingResult } from "../../metrics";
import { LEVELS } from "../../modules";
import type { PlayStatus } from "../../plays";
import { Watch } from "../player";
import { PlayStatusLabel } from "../plays";
import { GLOW, Note, PhiSlot, PICKED, Rank, Section, Slider, score7, signed } from "../primitives";

const MIN_ACCURACY = 70; // chart RKS is zero below this

function AccuracySlider({ value, onChange }: { value: number; onChange: (value: string) => void }) {
  const t = useT();
  const clamped = Math.min(100, Math.max(MIN_ACCURACY, value));
  const set = (next: number) =>
    onChange(Math.min(100, Math.max(MIN_ACCURACY, Math.round(next * 100) / 100)).toFixed(2));
  return (
    <div className="flex items-center gap-2.5 px-1 md:gap-4">
      <StepButton
        className="h-11 w-12"
        aria-label={t.overview.lowerAccuracy}
        onClick={() => set(clamped - 0.1)}
      >
        <Minus />
      </StepButton>
      <Slider
        value={clamped}
        min={MIN_ACCURACY}
        max={100}
        step={0.01}
        label={t.overview.accuracySlider}
        onChange={set}
        className="h-11"
      />
      <StepButton
        className="h-11 w-12"
        aria-label={t.overview.raiseAccuracy}
        onClick={() => set(clamped + 0.1)}
      >
        <Plus />
      </StepButton>
    </div>
  );
}

export function ChartDetail({
  ranking,
  chart,
  unplayed,
  accuracy,
  onAccuracy,
  onPick,
  best,
}: {
  best?: { status: PlayStatus; replay: string | null };
  ranking: RankingResult;
  chart: ChartMetric;
  // not in the save yet: `ranking` lacks it, so the projection adds it
  unplayed: boolean;
  accuracy: string;
  onAccuracy: (value: string) => void;
  onPick: (key: string) => void;
}) {
  const t = useT();
  const validAccuracy = accuracy !== "" && Number(accuracy) >= 0 && Number(accuracy) <= 100;
  const next = validAccuracy
    ? projectAccuracy(
        unplayed ? { ...ranking, charts: [...ranking.charts, chart] } : ranking,
        chart.key,
        Number(accuracy),
      )
    : undefined;
  const projected = next?.charts.find((record) => record.key === chart.key);
  const change = (next?.rankingScore ?? 0) - ranking.rankingScore;
  const bestIndex = ranking.best.findIndex((record) => record.key === chart.key);
  const phiIndex = ranking.phi.findIndex((record) => record.key === chart.key);
  const songLevels = (catalogSong(chart.songId)?.constants ?? []).flatMap((constant, levelIndex) =>
    constant == null
      ? []
      : [
          {
            constant,
            levelIndex,
            record: ranking.charts.find(
              (record) => record.songId === chart.songId && record.levelIndex === levelIndex,
            ),
          },
        ],
  );
  return (
    <Section aria-labelledby="detail-title">
      <h2
        id="detail-title"
        className="wrap-anywhere text-[clamp(1.875rem,3vw,2.75rem)] leading-tight"
      >
        <Link
          to="/charts/$id"
          params={{ id: chart.songId }}
          title={t.common.viewChart}
          className="hover:text-glow"
        >
          {chart.title}
        </Link>
      </h2>
      <Link
        to="/charts"
        search={{ q: chart.artist }}
        className="text-dim text-lg hover:text-glow"
        title={t.overview.artistSongs(chart.artist)}
      >
        {chart.artist}
      </Link>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-dim">
        {unplayed
          ? t.common.notPlayedYet
          : bestIndex >= 0
            ? t.song.best(bestIndex + 1)
            : t.overview.outsideBest(ranking.best.length)}
        {phiIndex >= 0 && (
          <span className={cx("text-lg", GLOW.phi)}>
            φ<PhiSlot index={phiIndex} />
          </span>
        )}
        {best && (
          <span className="ms-auto flex items-center gap-3.5">
            <PlayStatusLabel status={best.status} />
            <Watch replay={best.replay} />
          </span>
        )}
      </div>
      <div className="@container px-2 py-5">
        <Bar className="flex-wrap gap-x-2.5 gap-y-2 plate-[rgb(62_58_68/0.72)] p-0 pe-4 pb-2 @max-[38rem]:before:transform-none @min-[38rem]:flex-nowrap @min-[38rem]:pb-0">
          <ChoiceGroup
            aria-label={t.common.difficulty}
            className="flex w-[calc(100%+1rem)] shrink-0 self-stretch @min-[38rem]:w-auto"
          >
            {songLevels.map(({ constant, levelIndex, record }) => {
              const level = LEVELS[levelIndex]!;
              const name = `${level} ${constant.toFixed(1)}`;
              const title = record ? name : t.overview.levelUnplayed(name);
              return (
                <Choice
                  key={level}
                  checked={levelIndex === chart.levelIndex}
                  title={title}
                  onChange={() => onPick(record?.key ?? `${chart.songId}:${level}`)}
                  className={cx(
                    "min-h-16 flex-1 text-ink not-first:-ms-px has-checked:z-1 @min-[38rem]:w-16 @min-[38rem]:flex-none",
                    PICKED[level],
                    record ? "plate-white" : "plate-[rgb(255_255_255/0.5)]",
                  )}
                >
                  {/* the input can't be pointed at, this can */}
                  <span className="grid size-full place-content-center leading-none" title={title}>
                    <span className="text-3xl leading-none">{Math.floor(constant)}</span>
                    <span className="font-medium text-xs">{level}</span>
                  </span>
                </Choice>
              );
            })}
          </ChoiceGroup>
          <p
            className={cx(
              "ms-4 text-3xl leading-none tracking-wider @min-[38rem]:ms-auto @min-[38rem]:text-[2.625rem]",
              unplayed && "text-dim",
            )}
          >
            {score7(chart.score)}
          </p>
          <p className="whitespace-nowrap @min-[38rem]:self-end @min-[38rem]:pb-4">
            {unplayed ? t.overview.notPlayed : `${chart.accuracy.toFixed(2)}%`}
          </p>
          {!unplayed && (
            <Rank
              score={chart.score}
              fc={chart.fc}
              className="text-[2.625rem] @max-[38rem]:ms-auto @min-[38rem]:text-[2.875rem]"
            />
          )}
        </Bar>
      </div>

      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[1.375rem]">
        <FieldLabel htmlFor="project-accuracy" className="text-[length:inherit]">
          {t.overview.targetAccuracy}
        </FieldLabel>
        <span className="flex items-baseline gap-1">
          <Input
            id="project-accuracy"
            aria-label={t.overview.projectedAccuracy}
            type="number"
            min="0"
            max="100"
            step="0.01"
            aria-invalid={!validAccuracy}
            value={accuracy}
            onChange={(e) => onAccuracy(e.target.value)}
            className="w-28 text-end [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          />
          %
        </span>
      </div>
      <AccuracySlider value={Number(accuracy) || 0} onChange={onAccuracy} />
      <Note className="mt-2">{t.overview.dragHint}</Note>
      {!validAccuracy ? (
        <p className="text-dim" role="status">
          {t.overview.accuracyRange}
        </p>
      ) : (
        projected &&
        next && (
          <Stats className="mt-4 px-1">
            {[
              [t.overview.chartRks, projected.rks.toFixed(3)],
              [t.overview.projectedRks, next.rankingScore.toFixed(3)],
              [t.overview.change, signed(change, 3), change < 0 && "text-red"],
            ].map(([label, value, className]) => (
              <Stat key={label as string} className="min-w-22 px-2 py-1.5">
                <StatLabel>{label}</StatLabel>
                <StatValue className={cx("text-2xl md:text-3xl", className)}>{value}</StatValue>
              </Stat>
            ))}
          </Stats>
        )
      )}
    </Section>
  );
}

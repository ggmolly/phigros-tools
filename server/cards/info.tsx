"use no memo";

import { avatarUrl, score7 } from "../../src/components/primitives";
import type { ChartMetric } from "../../src/metrics";
import { LEVELS } from "../../src/modules";
import type { PlayerName } from "../../src/plays";
import { cached } from "../cache";
import { WORDS } from "../interactions/words";
import {
  Challenge,
  DIM,
  drawn,
  ellipsis,
  FAINT,
  Frame,
  Level,
  Line,
  picture,
  RankGlyph,
  Ribbon,
  Rks,
  render,
  row,
  Slanted,
  Stat,
  tileOf,
} from "./draw";
import { backdropOf, Stars, type Theme } from "./theme";

export interface InfoInput {
  layout: "classic" | "table" | "portrait";
  theme: Theme;
  player: PlayerName;
  rks: number;
  rank: number | null;
  points: number;
  pointsRank: number | null;
  challenge: number | null;
  // the save's data, as "12.5 GB"
  data: string | null;
  levels: { cleared: number; fc: number; phi: number; total: number }[];
  // a score and Full Combo standing for each grade, and how many bests have it
  grades: { score: number; fc: boolean; count: number }[];
  stats: { plays: number; notes: number; accuracy: number | null; maxcombo: number };
  joined: number;
  history: { day: string; rks: number }[];
  // the charts worth the most RKS, best first
  bests: ChartMetric[];
}

const SIZE = {
  classic: { width: 1600, height: 900 },
  table: { width: 1200, height: 960 },
  portrait: { width: 900, height: 1600 },
};

// skewing a panel leans it by its own height, so tall ones get the lean of a short one instead
const LEAN = 16;
const Box = ({ children, width }: { children: React.ReactNode; width: number }) => (
  <div
    style={{
      position: "relative",
      zIndex: 0,
      display: "flex",
      flexDirection: "column",
      width,
      padding: "14px 34px",
      gap: 6,
    }}
  >
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        zIndex: -1,
        background: "rgba(8,4,12,.58)",
        clipPath: `polygon(${LEAN}px 0, 100% 0, calc(100% - ${LEAN}px) 100%, 0 100%)`,
      }}
    />
    {children}
  </div>
);

export const renderInfoCard = cached(async (input: InfoInput) => {
  const { layout, theme, player } = input;
  const c = WORDS.card;
  const { width, height } = SIZE[layout];
  const shownBests = input.bests.slice(0, layout === "table" ? 3 : 5);
  const [backdrop, avatar, covers] = await Promise.all([
    backdropOf(theme, width),
    picture(avatarUrl(player.avatar), "avatar"),
    Promise.all(shownBests.map((chart) => tileOf(chart.songId))),
  ]);
  const half = layout === "classic" ? 740 : layout === "table" ? 540 : 820;
  const figure = (label: string, value: string, rank: number | null) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <div style={{ ...row, gap: 8 }}>
        <span style={{ fontSize: 34, lineHeight: 1 }}>{value}</span>
        {rank !== null && <span style={{ fontSize: 22, color: DIM }}>#{rank}</span>}
      </div>
      <span style={{ fontSize: 17, color: FAINT }}>{label}</span>
    </div>
  );
  const identity = (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <Ribbon player={player} avatar={avatar} width={layout === "table" ? 760 : half} size={48} />
      <div style={{ ...row, gap: 28 }}>
        <Rks value={input.rks} label={c.rks} height={84} />
        {input.rank !== null && figure(c.rank, `#${input.rank}`, null)}
        {figure(c.points, String(Math.round(input.points)), input.pointsRank)}
        <Challenge value={input.challenge} height={52} />
      </div>
    </div>
  );
  const numbers = (
    <Box width={half}>
      <div style={{ ...row }}>
        <Stat small label={c.plays} value={input.stats.plays} />
        <Stat small label={c.notes} value={input.stats.notes} />
        <Stat small label={c.maxCombo} value={input.stats.maxcombo} />
      </div>
      <div style={{ ...row, justifyContent: "space-between", fontSize: 20, color: DIM }}>
        <span>
          {c.accuracy} {input.stats.accuracy === null ? "-" : `${input.stats.accuracy.toFixed(2)}%`}
        </span>
        {input.data && (
          <span>
            {c.data} {input.data}
          </span>
        )}
        <span>
          {c.joined} {new Date(input.joined).toLocaleDateString("en-US", { dateStyle: "medium" })}
        </span>
      </div>
    </Box>
  );
  const levels = (
    <Box width={half}>
      {LEVELS.map((level, i) => {
        const counts = input.levels[i]!;
        return (
          <div key={level} style={{ ...row, gap: 16, fontSize: 20, height: 32 }}>
            <Level level={level} width={56} />
            <span style={{ width: 200, whiteSpace: "nowrap" }}>
              {`${c.cleared} ${counts.cleared}/${counts.total}`}
            </span>
            <span style={{ width: 120, color: DIM }}>FC {counts.fc}</span>
            <span style={{ color: DIM }}>φ {counts.phi}</span>
          </div>
        );
      })}
    </Box>
  );
  const grades = (
    <Box width={half}>
      <div style={{ ...row, justifyContent: "space-between", fontSize: 22 }}>
        {input.grades.map(({ score, fc, count }) => (
          <div
            key={`${score}${fc}`}
            style={{ display: "flex", flexDirection: "column", alignItems: "center" }}
          >
            <RankGlyph score={score} fc={fc} />
            <span style={{ color: DIM }}>{count}</span>
          </div>
        ))}
      </div>
    </Box>
  );
  // a line says nothing before the RKS has moved
  const { history } = input;
  const first = history[0];
  const last = history.at(-1);
  const moved = first && last && history.some((day) => day.rks !== first.rks);
  const dayOf = (day: string) =>
    new Date(day).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const trend = moved && (
    <Box width={half}>
      <div style={{ ...row, justifyContent: "space-between", fontSize: 18, color: FAINT }}>
        <span>{c.rks}</span>
        <span>
          {dayOf(first.day)} → {dayOf(last.day)}
        </span>
      </div>
      <Line
        values={history.map((day) => day.rks)}
        width={half - 68}
        height={layout === "table" ? 110 : 150}
        colour={theme.accent}
      />
      <div style={{ ...row, justifyContent: "space-between", fontSize: 20 }}>
        <span style={{ color: DIM }}>{first.rks.toFixed(2)}</span>
        <span style={{ color: theme.accent }}>
          {last.rks >= first.rks ? "+" : ""}
          {(last.rks - first.rks).toFixed(2)}
        </span>
        <span>{last.rks.toFixed(2)}</span>
      </div>
    </Box>
  );
  const bests = shownBests.length > 0 && (
    <Box width={half}>
      <span style={{ fontSize: 18, color: FAINT }}>{c.bests}</span>
      {shownBests.map((chart, i) => (
        <div key={chart.key} style={{ ...row, gap: 14, height: 54 }}>
          {covers[i] ? (
            <Slanted src={covers[i]} width={96} height={54} />
          ) : (
            <div style={{ width: 96, flexShrink: 0 }} />
          )}
          <span style={{ ...ellipsis, fontSize: 20, flex: 1 }}>{chart.title}</span>
          <Level
            level={chart.level}
            text={`${chart.level} ${chart.constant.toFixed(1)}`}
            width={88}
          />
          {layout !== "table" && (
            <span style={{ fontSize: 20, width: 92, flexShrink: 0 }}>{score7(chart.score)}</span>
          )}
          <span style={{ fontSize: 22, width: 30, flexShrink: 0 }}>
            <RankGlyph score={chart.score} fc={chart.fc} />
          </span>
          <span style={{ fontSize: 22, width: 64, flexShrink: 0, textAlign: "right" }}>
            {chart.rks.toFixed(2)}
          </span>
        </div>
      ))}
    </Box>
  );
  const lines = (
    <div style={{ display: "flex", flexDirection: layout === "table" ? "row" : "column", gap: 16 }}>
      {trend}
      {bests}
    </div>
  );
  const column = (...children: React.ReactNode[]) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>{children}</div>
  );
  return render(
    <Frame date={new Date()} backdrop={backdrop} width={width} height={height}>
      {theme.stars && <Stars seed={player.id} width={width} height={height} />}
      <div
        style={{
          display: "flex",
          flexDirection: layout === "classic" ? "row" : "column",
          gap: 24,
          paddingLeft: 40,
          marginTop: 32,
        }}
      >
        {layout === "classic" ? (
          <>
            {column(identity, numbers, levels, grades)}
            {lines}
          </>
        ) : layout === "table" ? (
          <>
            {identity}
            <div style={{ display: "flex", gap: 24 }}>
              {column(numbers, grades)}
              {levels}
            </div>
            {lines}
          </>
        ) : (
          column(identity, numbers, levels, grades, lines)
        )}
      </div>
    </Frame>,
    { width, height },
  );
}, drawn);

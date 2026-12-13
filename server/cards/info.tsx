"use no memo";

import { avatarUrl, challengeRank } from "../../src/components/primitives";
import type { Locale } from "../../src/i18n/locales";
import { messagesOf } from "../../src/i18n/messages";
import { LEVELS } from "../../src/modules";
import type { PlayerName } from "../../src/plays";
import { cached } from "../cache";
import {
  DIM,
  drawn,
  FAINT,
  Frame,
  Level,
  Line,
  Para,
  picture,
  RankGlyph,
  Ribbon,
  Rks,
  render,
  row,
  Stat,
} from "./draw";
import { backdropOf, Stars, type Theme } from "./theme";

export interface InfoInput {
  layout: "classic" | "table" | "portrait";
  theme: Theme;
  locale: Locale;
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
  trend: number[];
  // the RKS counting only charts at or above 70%, 70.5%... 100%
  curve: number[];
}

const SIZE = {
  classic: { width: 1600, height: 900 },
  table: { width: 1200, height: 900 },
  portrait: { width: 900, height: 1600 },
};

const Box = ({ children, width }: { children: React.ReactNode; width: number }) => (
  <Para
    fill="rgba(8,4,12,.58)"
    style={{ width, flexDirection: "column", alignItems: "stretch", padding: "14px 34px", gap: 6 }}
  >
    {children}
  </Para>
);

export const renderInfoCard = cached(async (input: InfoInput) => {
  const { layout, theme, locale, player } = input;
  const c = messagesOf(locale).discord.card;
  const { width, height } = SIZE[layout];
  const tag = locale === "en" ? "en-US" : locale;
  const [backdrop, avatar] = await Promise.all([
    backdropOf(theme, width),
    picture(avatarUrl(player.avatar), "avatar"),
  ]);
  const challenge = input.challenge === null ? undefined : challengeRank(input.challenge);
  const half = layout === "classic" ? 740 : layout === "table" ? 540 : 820;
  const identity = (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <Ribbon player={player} avatar={avatar} width={half} size={48} />
      <div style={{ ...row, gap: 20 }}>
        <Rks value={input.rks} label={c.rks} height={84} />
        <div style={{ display: "flex", flexDirection: "column", fontSize: 22, gap: 4 }}>
          {input.rank !== null && <span>#{input.rank}</span>}
          <span style={{ color: DIM }}>
            {c.points} {Math.round(input.points)}
            {input.pointsRank !== null ? ` · #${input.pointsRank}` : ""}
          </span>
        </div>
        {challenge && (
          <Para fill={challenge.colour} style={{ height: 44, paddingLeft: 20, paddingRight: 20 }}>
            <span style={{ fontSize: 24, fontWeight: 600 }}>{challenge.level}</span>
          </Para>
        )}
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
          {c.joined} {new Date(input.joined).toLocaleDateString(tag, { dateStyle: "medium" })}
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
  const lines = (
    <div style={{ display: "flex", flexDirection: layout === "table" ? "row" : "column", gap: 16 }}>
      <Box width={half}>
        <span style={{ fontSize: 18, color: FAINT }}>{c.rks}</span>
        <Line values={input.trend} width={half - 68} height={150} colour={theme.accent} />
      </Box>
      <Box width={half}>
        <span style={{ fontSize: 18, color: FAINT }}>
          {c.rks} / {c.accuracy} 70% → 100%
        </span>
        <Line values={input.curve} width={half - 68} height={150} colour={theme.accent} />
      </Box>
    </div>
  );
  const column = (...children: React.ReactNode[]) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>{children}</div>
  );
  return render(
    <Frame date={new Date()} backdrop={backdrop} width={width} height={height} locale={locale}>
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

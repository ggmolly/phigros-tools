"use no memo";

import type { ChartMetric, SkillScore } from "../../src/metrics";
import type { PlayerName } from "../../src/plays";
import { WORDS } from "../interactions/words";
import { render } from "./art";
import {
  column,
  coverOf,
  DIM,
  drawn,
  ellipsis,
  FAINT,
  Level,
  PANEL,
  Para,
  Ribbon,
  row,
  Slanted,
} from "./draw";
import { type Theme, Themed } from "./theme";

const R = 170;
const CX = 290;
const CY = 225;

const point = (i: number, radius: number) => {
  const angle = (i / 8) * 2 * Math.PI - Math.PI / 2;
  return [CX + Math.cos(angle) * radius, CY + Math.sin(angle) * radius] as const;
};
const polygon = (radii: number[]) =>
  `${radii
    .map(
      (radius, i) =>
        `${i ? "L" : "M"}${point(i, radius)
          .map((v) => v.toFixed(1))
          .join(" ")}`,
    )
    .join(" ")} Z`;

// a skill score of 0 is the player's usual accuracy, the player's widest gap nearly reaches an edge
// gaps under half a point of accuracy stay small so noise doesn't look like a skill
const radiiOf = (scores: SkillScore[]) => {
  const scale = Math.max(0.5, ...scores.map((s) => Math.abs(s.score ?? 0)));
  return scores.map((s) => 0.5 + (0.45 * (s.score ?? 0)) / scale);
};

// the skills a player is best and worst at, against their usual accuracy at each constant (skillProfile)
export const strongAndWeak = (scores: SkillScore[]) => {
  const known = scores.filter((s) => s.score !== undefined).sort((a, b) => b.score! - a.score!);
  return {
    best: known.filter((s) => s.score! > 0.15).slice(0, 2),
    worst: known
      .filter((s) => s.score! < -0.15)
      .slice(-2)
      .reverse(),
  };
};

function Pick({ chart, label }: { chart: ChartMetric; label: string }) {
  return (
    <Para fill={PANEL} style={{ width: 560, height: 60, paddingRight: 20 }}>
      <Slanted src={coverOf(chart.songId)} width={107} height={60} />
      <div style={{ ...column, marginLeft: 14, gap: 2, flex: 1 }}>
        <span style={{ fontSize: 20, lineHeight: 1.1 }}>{label}</span>
        <div style={{ ...row, gap: 10 }}>
          <Level level={chart.level} />
          <span style={{ ...ellipsis, fontSize: 16, color: DIM, maxWidth: 260 }}>
            {chart.title}
          </span>
          <span style={{ fontSize: 16 }}>{chart.accuracy.toFixed(2)}%</span>
        </div>
      </div>
    </Para>
  );
}

export const renderSkillsCard = drawn(
  "renderSkillsCard",
  ({ scores, player, theme }: { scores: SkillScore[]; player: PlayerName; theme: Theme }) => {
    const c = WORDS.card;
    const { best, worst } = strongAndWeak(scores);
    const empty = scores.every((s) => s.score === undefined);
    return render(
      <Themed theme={theme} seed={player.id}>
        <div style={{ display: "flex", paddingLeft: 40, marginTop: 8 }}>
          <div style={{ display: "flex", position: "relative", width: 580, height: 480 }}>
            <svg width={580} height={480} viewBox="0 0 580 480" aria-hidden="true">
              <path
                d={[0.25, 0.5, 0.75, 1].map((r) => polygon(Array(8).fill(R * r))).join(" ")}
                fill="none"
                stroke="rgba(255,255,255,.25)"
                strokeWidth="1.5"
              />
              {!empty && (
                <path
                  d={polygon(radiiOf(scores).map((radius) => R * radius))}
                  fill={`${theme.accent}55`}
                  stroke={theme.accent}
                  strokeWidth="3"
                />
              )}
            </svg>
            {scores.map((s, i) => {
              const [x, y] = point(i, R + 34);
              return (
                <span
                  key={s.skill}
                  style={{
                    position: "absolute",
                    left: x - 60,
                    top: y - 13,
                    width: 120,
                    display: "flex",
                    justifyContent: "center",
                    fontSize: 20,
                    color: s.score === undefined ? FAINT : "#fff",
                  }}
                >
                  {c.skill[s.skill]}
                </span>
              );
            })}
          </div>
          <div style={{ ...column, gap: 8 }}>
            <Ribbon player={player} width={560} size={36} />
            {empty ? (
              <span style={{ fontSize: 28, color: DIM, marginTop: 20 }}>{c.fewPlays}</span>
            ) : (
              <>
                {best.length > 0 && (
                  <span style={{ fontSize: 20, color: FAINT }}>{c.strengths}</span>
                )}
                {best.map((s) => (
                  <Pick key={s.skill} chart={s.best!} label={c.skill[s.skill]} />
                ))}
                {worst.length > 0 && (
                  <span style={{ fontSize: 20, color: FAINT }}>{c.weaknesses}</span>
                )}
                {worst.map((s) => (
                  <Pick key={s.skill} chart={s.worst!} label={c.skill[s.skill]} />
                ))}
              </>
            )}
          </div>
        </div>
      </Themed>,
    );
  },
);

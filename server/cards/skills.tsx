"use no memo";

import { avatarUrl } from "../../src/components/primitives";
import type { ChartMetric, SkillScore } from "../../src/metrics";
import type { PlayerName } from "../../src/plays";
import { cached } from "../cache";
import { WORDS } from "../interactions/words";
import {
  DIM,
  drawn,
  ellipsis,
  FAINT,
  Frame,
  Level,
  Para,
  type Picture,
  picture,
  Ribbon,
  render,
  row,
  Slanted,
  tileOf,
} from "./draw";
import { backdropOf, Stars, type Theme } from "./theme";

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

function Pick({ chart, cover, label }: { chart: ChartMetric; cover?: Picture; label: string }) {
  return (
    <Para fill="rgba(8,4,12,.62)" style={{ width: 560, height: 60, paddingRight: 20 }}>
      {cover ? <Slanted src={cover} width={107} height={60} /> : <div style={{ width: 107 }} />}
      <div style={{ display: "flex", flexDirection: "column", marginLeft: 14, gap: 2, flex: 1 }}>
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

export const renderSkillsCard = cached(
  async ({ scores, player, theme }: { scores: SkillScore[]; player: PlayerName; theme: Theme }) => {
    const c = WORDS.card;
    const { best, worst } = strongAndWeak(scores);
    const picks = [...best.map((s) => s.best!), ...worst.map((s) => s.worst!)];
    const [backdrop, avatar, covers] = await Promise.all([
      backdropOf(theme, 1200),
      picture(avatarUrl(player.avatar), "avatar"),
      Promise.all(picks.map((chart) => tileOf(chart.songId))),
    ]);
    const empty = scores.every((s) => s.score === undefined);
    return render(
      <Frame date={new Date()} backdrop={backdrop}>
        {theme.stars && <Stars seed={player.id} width={1200} height={630} />}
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
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Ribbon player={player} avatar={avatar} width={560} size={36} />
            {empty ? (
              <span style={{ fontSize: 28, color: DIM, marginTop: 20 }}>{c.fewPlays}</span>
            ) : (
              <>
                {best.length > 0 && (
                  <span style={{ fontSize: 20, color: FAINT }}>{c.strengths}</span>
                )}
                {best.map((s, i) => (
                  <Pick key={s.skill} chart={s.best!} cover={covers[i]} label={c.skill[s.skill]} />
                ))}
                {worst.length > 0 && (
                  <span style={{ fontSize: 20, color: FAINT }}>{c.weaknesses}</span>
                )}
                {worst.map((s, i) => (
                  <Pick
                    key={s.skill}
                    chart={s.worst!}
                    cover={covers[best.length + i]}
                    label={c.skill[s.skill]}
                  />
                ))}
              </>
            )}
          </div>
        </div>
      </Frame>,
    );
  },
  drawn,
);

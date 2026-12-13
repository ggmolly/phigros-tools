"use no memo";

import { avatarUrl, score7, signed } from "../../src/components/primitives";
import type { Locale } from "../../src/i18n/locales";
import { messagesOf } from "../../src/i18n/messages";
import { chartRks } from "../../src/metrics";
import { LEVELS } from "../../src/modules";
import type { PlayerName } from "../../src/plays";
import { cached } from "../cache";
import {
  DIM,
  drawn,
  ellipsis,
  FAINT,
  Frame,
  Level,
  Line,
  Para,
  picture,
  Ribbon,
  render,
  row,
  Slanted,
  tileOf,
} from "./draw";
import { backdropOf, Stars, type Theme } from "./theme";

export interface HistoryRow {
  song: string;
  title: string;
  level: string;
  constant: number | null;
  score: number;
  accuracy: number | null;
  was: number | null;
  wasAccuracy: number | null;
  rank: number;
}

export interface HistoryDay {
  day: string;
  rks: number | null;
  change: number | null;
  rows: HistoryRow[];
}

export interface HistoryInput {
  layout: "classic" | "timeline" | "summary";
  theme: Theme;
  locale: Locale;
  player: PlayerName;
  days: HistoryDay[];
  // the RKS of each day shown, oldest first
  trend: number[];
}

// what a new best gave: unknown when either accuracy wasn't kept
export const gainOf = (r: HistoryRow) =>
  r.constant !== null && r.accuracy !== null && r.wasAccuracy !== null
    ? chartRks(r.accuracy, r.constant) - chartRks(r.wasAccuracy, r.constant)
    : undefined;

function Best({
  r,
  cover,
  width,
  locale,
}: {
  r: HistoryRow;
  cover?: string;
  width: number;
  locale: Locale;
}) {
  const c = messagesOf(locale).discord.card;
  const gain = gainOf(r);
  return (
    <Para fill="rgba(8,4,12,.62)" style={{ width, height: 96, paddingRight: 20 }}>
      {cover ? <Slanted src={cover} width={170} height={96} /> : <div style={{ width: 170 }} />}
      <div style={{ display: "flex", flexDirection: "column", marginLeft: 14, gap: 4, flex: 1 }}>
        <div style={{ ...row, gap: 10 }}>
          <Level level={r.level} />
          <span style={{ ...ellipsis, fontSize: 22, maxWidth: width - 330 }}>{r.title}</span>
        </div>
        <span style={{ fontSize: 22 }}>
          {r.was === null ? c.new : score7(r.was)} → {score7(r.score)}
        </span>
        <span style={{ fontSize: 16, color: DIM }}>
          {r.wasAccuracy !== null ? `${r.wasAccuracy.toFixed(2)}% → ` : ""}
          {r.accuracy !== null ? `${r.accuracy.toFixed(2)}%` : ""}
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
        <span style={{ fontSize: 22 }}>#{r.rank}</span>
        {gain !== undefined && (
          <span style={{ fontSize: 18, color: "#5bd68f" }}>{signed(gain, 2)}</span>
        )}
      </div>
    </Para>
  );
}

const dateOf = (day: string, locale: Locale) =>
  new Date(day).toLocaleDateString(locale === "en" ? "en-US" : locale, { dateStyle: "medium" });

function DayHead({ day, locale }: { day: HistoryDay; locale: Locale }) {
  return (
    <div style={{ ...row, height: 40, gap: 16, fontSize: 22 }}>
      <span>{dateOf(day.day, locale)}</span>
      {day.rks !== null && <span style={{ color: DIM }}>RKS {day.rks.toFixed(2)}</span>}
      {day.change !== null && day.change !== 0 && (
        <span style={{ color: day.change > 0 ? "#5bd68f" : "#f0606b" }}>
          {signed(day.change, 2)}
        </span>
      )}
    </div>
  );
}

const HEADER = 96 + 40 + 110 + 80;
export const historyHeight = (layout: HistoryInput["layout"], days: HistoryDay[]) =>
  layout === "summary"
    ? 630
    : HEADER +
      days.reduce(
        (sum, day) =>
          sum +
          44 +
          (layout === "classic" ? Math.ceil(day.rows.length / 2) : day.rows.length) * 104,
        0,
      );

export const renderHistoryCard = cached(async (input: HistoryInput) => {
  const { layout, theme, locale, player, days } = input;
  const c = messagesOf(locale).discord.card;
  const width = layout === "timeline" ? 900 : 1200;
  const height = historyHeight(layout, days);
  const rows = days.flatMap((day) => day.rows);
  const [backdrop, avatar, covers] = await Promise.all([
    backdropOf(theme, width),
    picture(avatarUrl(player.avatar), "avatar"),
    layout === "summary" ? [] : Promise.all(rows.map((r) => tileOf(r.song))),
  ]);
  const coverOf = (r: HistoryRow) => covers[rows.indexOf(r)];
  const top = (
    <div style={{ ...row, height: 110, marginTop: 40, paddingLeft: 40, gap: 28 }}>
      <Ribbon player={player} avatar={avatar} width={560} size={40} />
      <span style={{ fontSize: 40 }}>{c.history}</span>
    </div>
  );
  let body: React.ReactNode;
  if (layout === "summary") {
    const gains = rows
      .map((r) => ({ r, gain: gainOf(r) }))
      .filter((g): g is { r: HistoryRow; gain: number } => g.gain !== undefined)
      .sort((a, b) => b.gain - a.gain)
      .slice(0, 5);
    const first = input.trend[0];
    const last = input.trend.at(-1);
    const oldest = days.at(-1)?.day;
    const newest = days[0]?.day;
    body = (
      <div style={{ display: "flex", gap: 40, paddingLeft: 40, paddingRight: 40, marginTop: 10 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, width: 500 }}>
          {oldest && newest && (
            <span style={{ fontSize: 22, color: DIM }}>
              {oldest === newest
                ? dateOf(newest, locale)
                : `${dateOf(oldest, locale)} – ${dateOf(newest, locale)}`}
            </span>
          )}
          <span style={{ fontSize: 34 }}>{`${c.history}: ${rows.length}`}</span>
          {first !== undefined && last !== undefined && first !== last && (
            <span style={{ fontSize: 28 }}>{`RKS ${first.toFixed(2)} → ${last.toFixed(2)}`}</span>
          )}
          {input.trend.length > 1 && (
            <Line values={input.trend} width={480} height={110} colour={theme.accent} />
          )}
          <div style={{ ...row, gap: 18, fontSize: 20, marginTop: 6 }}>
            {LEVELS.map((level) => (
              <div key={level} style={{ ...row, gap: 6 }}>
                <Level level={level} width={48} />
                <span>{rows.filter((r) => r.level === level).length}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
          {gains.length > 0 && <span style={{ fontSize: 22, color: FAINT }}>{c.gained}</span>}
          {(gains.length ? gains : rows.slice(0, 5).map((r) => ({ r, gain: undefined }))).map(
            ({ r, gain }) => (
              <div key={`${r.song}${r.level}${r.score}`} style={{ ...row, gap: 12, fontSize: 22 }}>
                <Level level={r.level} />
                <span style={{ ...ellipsis, flex: 1 }}>{r.title}</span>
                {gain === undefined ? (
                  <span style={{ color: DIM }}>{score7(r.score)}</span>
                ) : (
                  <span style={{ color: "#5bd68f" }}>{signed(gain, 2)}</span>
                )}
              </div>
            ),
          )}
        </div>
      </div>
    );
  } else
    body = (
      <div style={{ display: "flex", flexDirection: "column", paddingLeft: 40, paddingRight: 40 }}>
        {days.map((day) => (
          <div
            key={day.day}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              marginBottom: 4,
              ...(layout === "timeline" && {
                borderLeft: `3px solid ${theme.accent}`,
                paddingLeft: 24,
              }),
            }}
          >
            <DayHead day={day} locale={locale} />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {day.rows.map((r) => (
                <Best
                  key={`${r.song}${r.level}${r.score}`}
                  r={r}
                  cover={coverOf(r)}
                  width={layout === "classic" ? 552 : 790}
                  locale={locale}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  return render(
    <Frame date={new Date()} backdrop={backdrop} width={width} height={height} locale={locale}>
      {theme.stars && <Stars seed={player.id} width={width} height={height} />}
      {top}
      {body}
    </Frame>,
    { width, height },
  );
}, drawn);

"use no memo";

import { type CatalogSong, constantOf as constantIn, songLevels } from "../../src/catalog";
import { MOD_COLORS, MOD_PATHS } from "../../src/components/modifiers";
import { avatarUrl, score7 } from "../../src/components/primitives";
import { activeMods } from "../../src/coo";
import { game } from "../../src/game";
import type { Locale } from "../../src/i18n/locales";
import { messagesOf } from "../../src/i18n/messages";
import { type ChartMetric, chartRks, type TargetSuggestion } from "../../src/metrics";
import { LEVEL_COLORS, LEVELS } from "../../src/modules";
import type { PlayedChart, PlayerName, PlayerProfile } from "../../src/plays";
import { cached } from "../cache";
import type { LevelStats, Ranked } from "../interactions/data";
import {
  DIM,
  drawn,
  ellipsis,
  FAINT,
  Frame,
  Icon,
  Level,
  Para,
  picture,
  RankGlyph,
  Ribbon,
  render,
  row,
  Slanted,
  tileOf,
} from "./draw";
import { backdropOf, Stars, type Theme } from "./theme";

const W = 1200;

type Cell = React.ReactNode;
interface Column {
  label: string;
  // 0 takes what's left
  width: number;
}
interface Table {
  title: string;
  note?: string;
  columns: Column[];
  // `edge` outlines a row in that colour
  rows: { song?: string; avatar?: string; edge?: string; cells: Cell[] }[];
  theme: Theme;
  locale: Locale;
  seed: string;
  player?: PlayerName;
  // a song whose cover stands before the title when there's no player
  song?: string;
  rowHeight?: number;
}

// a title, then a row per item: the shape most of the bot's cards share
async function table({
  title,
  note,
  columns,
  rows,
  theme,
  locale,
  seed,
  player,
  song,
  rowHeight = 64,
}: Table) {
  const height = Math.max(630, 96 + 40 + 110 + 36 + rows.length * (rowHeight + 4) + 90);
  const [backdrop, avatar, cover, covers, avatars] = await Promise.all([
    backdropOf(theme, W),
    player && picture(avatarUrl(player.avatar), "avatar"),
    song && tileOf(song),
    Promise.all(rows.map((r) => r.song && tileOf(r.song))),
    Promise.all(rows.map((r) => r.avatar !== undefined && picture(avatarUrl(r.avatar), "avatar"))),
  ]);
  const pictured = rows.some((r) => r.song || r.avatar !== undefined);
  const tile = Math.round((rowHeight * 16) / 9);
  return render(
    <Frame date={new Date()} backdrop={backdrop} height={height} locale={locale}>
      {theme.stars && <Stars seed={seed} width={W} height={height} />}
      <div style={{ ...row, height: 110, marginTop: 40, paddingLeft: 40, gap: 28 }}>
        {player && <Ribbon player={player} avatar={avatar || undefined} width={560} size={40} />}
        {cover && <Slanted src={cover} width={196} height={110} />}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 40 }}>{title}</span>
          {note && <span style={{ fontSize: 22, color: DIM }}>{note}</span>}
        </div>
      </div>
      <div
        style={{
          ...row,
          height: 36,
          paddingLeft: 40 + (pictured ? tile + 16 : 24),
          paddingRight: 60,
          fontSize: 18,
        }}
      >
        {columns.map(({ label, width }) => (
          <span key={label} style={{ color: FAINT, ...(width ? { width } : { flex: 1 }) }}>
            {label}
          </span>
        ))}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 4,
          paddingLeft: 40,
          paddingRight: 40,
        }}
      >
        {rows.map((r, i) => (
          <Para
            // biome-ignore lint/suspicious/noArrayIndexKey: rows are drawn once in this order
            key={i}
            fill="rgba(8,4,12,.6)"
            edge={r.edge}
            style={{ height: rowHeight, paddingRight: 20 }}
          >
            {pictured &&
              (covers[i] || avatars[i] ? (
                <Slanted
                  src={(covers[i] || avatars[i]) as string}
                  width={tile}
                  height={rowHeight}
                />
              ) : (
                <div style={{ width: tile, flexShrink: 0 }} />
              ))}
            <div style={{ ...row, marginLeft: pictured ? 16 : 24, flex: 1 }}>
              {r.cells.map((cell, j) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: columns never move
                  key={j}
                  style={{
                    ...row,
                    fontSize: 22,
                    ...(columns[j]?.width
                      ? { width: columns[j]!.width, flexShrink: 0 }
                      : { flex: 1 }),
                  }}
                >
                  {cell}
                </div>
              ))}
            </div>
          </Para>
        ))}
      </div>
    </Frame>,
    { width: W, height },
  );
}

const Title = ({ text }: { text: string }) => (
  <span style={{ ...ellipsis, fontSize: 22 }}>{text}</span>
);
const constantOf = (chart: ChartMetric) => (
  <Level level={chart.level} text={`${chart.level} ${chart.constant.toFixed(1)}`} width={92} />
);

interface Base {
  theme: Theme;
  locale: Locale;
  player: PlayerName;
}

export const renderTargetsCard = cached(
  async ({ targets, ...base }: Base & { targets: TargetSuggestion[] }) => {
    const c = messagesOf(base.locale).discord.card;
    return table({
      ...base,
      seed: base.player.id,
      title: c.targets,
      columns: [
        { label: "", width: 0 },
        { label: "", width: 110 },
        { label: c.accuracy, width: 230 },
        { label: "", width: 110 },
      ],
      rows: targets.map((target) => ({
        song: target.songId,
        cells: [
          <div key="t" style={{ display: "flex", flexDirection: "column" }}>
            <Title text={target.title} />
            {target.similarTo && (
              <span style={{ ...ellipsis, fontSize: 16, color: FAINT }}>
                ≈ {target.similarTo.title}
              </span>
            )}
          </div>,
          constantOf(target),
          <span key="a">
            {target.accuracy ? `${target.accuracy.toFixed(2)}%` : c.unplayed} →{" "}
            {target.targetAccuracy >= 100 ? "φ" : `${target.targetAccuracy.toFixed(2)}%`}
          </span>,
          <span key="r" style={{ color: target.reach === "likely" ? base.theme.accent : DIM }}>
            {target.reach === "likely" ? c.likely : c.stretch}
          </span>,
        ],
      })),
    });
  },
  drawn,
);

export interface ProgressRow {
  label: string;
  cells: ({ played: number; total: number; fc: number; phi: number } | null)[];
}

export const renderProgressCard = cached(
  async ({ levels, rows, ...base }: Base & { levels: string[]; rows: ProgressRow[] }) => {
    const c = messagesOf(base.locale).discord.card;
    return table({
      ...base,
      seed: base.player.id,
      title: c.progress,
      rowHeight: 44,
      columns: [
        { label: c.constant, width: 100 },
        ...levels.flatMap((level) => [
          { label: `${level} ${c.cleared}`, width: 0 },
          { label: `${level} FC`, width: 0 },
          { label: `${level} φ`, width: 0 },
        ]),
      ],
      rows: rows.map((r) => ({
        cells: [
          <span key="l" style={{ fontSize: 24 }}>
            {r.label}
          </span>,
          ...r.cells.flatMap((cell, i) =>
            cell
              ? [
                  <div key={`c${levels[i]}`} style={{ ...row, gap: 10, fontSize: 20 }}>
                    <span style={{ width: 64 }}>{`${cell.played}/${cell.total}`}</span>
                    <div
                      style={{
                        display: "flex",
                        width: 50,
                        height: 8,
                        background: "rgba(255,255,255,.15)",
                      }}
                    >
                      <div
                        style={{
                          width: (50 * cell.played) / Math.max(1, cell.total),
                          background: base.theme.accent,
                        }}
                      />
                    </div>
                  </div>,
                  <span key={`f${levels[i]}`} style={{ fontSize: 20 }}>
                    {cell.fc}
                  </span>,
                  <span key={`p${levels[i]}`} style={{ fontSize: 20 }}>
                    {cell.phi}
                  </span>,
                ]
              : [
                  <span key={`c${levels[i]}`} style={{ color: FAINT }}>
                    -
                  </span>,
                  "",
                  "",
                ],
          ),
        ],
      })),
    });
  },
  drawn,
);

export const renderChartsCard = cached(
  async ({ charts, note, ...base }: Base & { charts: ChartMetric[]; note: string }) => {
    const c = messagesOf(base.locale).discord.card;
    return table({
      ...base,
      seed: base.player.id,
      title: c.charts,
      note,
      rowHeight: 44,
      columns: [
        { label: "", width: 0 },
        { label: c.constant, width: 110 },
        { label: c.score, width: 130 },
        { label: c.accuracy, width: 120 },
        { label: "", width: 40 },
        { label: c.rks, width: 80 },
      ],
      rows: charts.map((chart) => ({
        cells: chart.accuracy
          ? [
              <Title key="t" text={chart.title} />,
              constantOf(chart),
              score7(chart.score),
              `${chart.accuracy.toFixed(2)}%`,
              <RankGlyph key="g" score={chart.score} fc={chart.fc} />,
              chart.rks.toFixed(2),
            ]
          : [
              <Title key="t" text={chart.title} />,
              constantOf(chart),
              <span key="u" style={{ color: FAINT, whiteSpace: "nowrap" }}>
                {c.unplayed}
              </span>,
              "",
              "",
              "",
            ],
      })),
    });
  },
  drawn,
);

export const renderRecentCard = cached(
  async ({ plays, titles, ...base }: Base & { plays: PlayedChart[]; titles: string[] }) => {
    const c = messagesOf(base.locale).discord.card;
    const tag = base.locale === "en" ? "en-US" : base.locale;
    return table({
      ...base,
      seed: base.player.id,
      title: c.recent,
      rowHeight: 48,
      columns: [
        { label: "", width: 0 },
        { label: "", width: 80 },
        { label: c.score, width: 120 },
        { label: c.accuracy, width: 100 },
        { label: "", width: 40 },
        { label: "", width: 110 },
        { label: "", width: 110 },
      ],
      rows: plays.map((play, i) => ({
        song: play.fan ? undefined : play.song,
        cells: [
          <Title key="t" text={titles[i]!} />,
          <Level key="l" level={play.level} />,
          score7(play.total),
          `${play.accuracy.toFixed(2)}%`,
          <RankGlyph key="g" score={play.score} fc={play.fc} />,
          <div key="m" style={{ ...row, gap: 3 }}>
            {activeMods(play.mods).map(([, id, , , kind]) => (
              <div
                key={id}
                style={{
                  display: "flex",
                  padding: 2,
                  borderRadius: 4,
                  background: MOD_COLORS[kind],
                }}
              >
                <Icon d={MOD_PATHS[id]} size={16} colour="#06202b" />
              </div>
            ))}
          </div>,
          <span key="d" style={{ fontSize: 18, color: DIM }}>
            {play.date
              ? new Date(play.date).toLocaleDateString(tag, { month: "short", day: "numeric" })
              : ""}
          </span>,
        ],
      })),
    });
  },
  drawn,
);

export const renderRankingCard = cached(
  async ({
    ranked,
    by,
    title,
    ...base
  }: Omit<Base, "player"> & { ranked: Ranked[]; by: "rks" | "points"; title: string }) => {
    const c = messagesOf(base.locale).discord.card;
    const strong = (on: boolean) => ({ fontSize: on ? 26 : 20, color: on ? "#fff" : DIM });
    return table({
      ...base,
      seed: title,
      title,
      columns: [
        { label: "", width: 70 },
        { label: "", width: 0 },
        { label: c.rks, width: 120 },
        { label: c.points, width: 140 },
      ],
      rows: ranked.map(({ rank, player, rks, points }) => ({
        avatar: player.avatar,
        cells: [
          `#${rank}`,
          <span key="n" style={{ ...ellipsis, fontSize: 24 }}>
            {player.name}
            <span style={{ color: FAINT, fontSize: 18 }}>
              #{String(player.number).padStart(4, "0")}
            </span>
          </span>,
          <span key="r" style={strong(by === "rks")}>
            {rks.toFixed(2)}
          </span>,
          <span key="p" style={strong(by === "points")}>
            {Math.round(points)}
          </span>,
        ],
      })),
    });
  },
  drawn,
);

export interface Side {
  profile: Pick<PlayerProfile, "player" | "rks" | "rank" | "points" | "stats">;
  wins: number;
  // the charts won by the most: title, level, score difference
  best: { title: string; level: string; by: number }[];
}

// two players mirrored around the labels
export const renderCompareCard = cached(
  async ({
    sides,
    shared,
    ...base
  }: Omit<Base, "player"> & { sides: [Side, Side]; shared: number }) => {
    const c = messagesOf(base.locale).discord.card;
    const [backdrop, ...avatars] = await Promise.all([
      backdropOf(base.theme, W),
      ...sides.map((side) => picture(avatarUrl(side.profile.player.avatar), "avatar")),
    ]);
    const lines: [string, (side: Side) => string][] = [
      [c.rks, (s) => s.profile.rks.toFixed(2)],
      [c.rank, (s) => (s.profile.rank ? `#${s.profile.rank}` : "-")],
      [c.points, (s) => String(Math.round(s.profile.points))],
      [c.cleared, (s) => String(s.profile.stats.cleared)],
      [c.fullCombo, (s) => String(s.profile.stats.fc)],
      [c.phi, (s) => String(s.profile.stats.phi)],
      [
        c.accuracy,
        (s) =>
          s.profile.stats.accuracy === null ? "-" : `${s.profile.stats.accuracy.toFixed(2)}%`,
      ],
      [`${c.wins} (${shared})`, (s) => String(s.wins)],
    ];
    const side = (s: Side, i: number) => (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: i ? "flex-start" : "flex-end",
          width: 440,
          gap: 4,
        }}
      >
        {lines.map(([label, value]) => (
          <span key={label} style={{ fontSize: 24, height: 30 }}>
            {value(s)}
          </span>
        ))}
        {s.best.map((b) => (
          <span
            key={b.title + b.level}
            style={{ ...ellipsis, fontSize: 15, color: DIM, maxWidth: 440, height: 20 }}
          >
            {b.title} [{b.level}] +{b.by}
          </span>
        ))}
      </div>
    );
    return render(
      <Frame date={new Date()} backdrop={backdrop} locale={base.locale}>
        {base.theme.stars && <Stars seed="compare" width={W} height={630} />}
        <div
          style={{
            ...row,
            justifyContent: "space-between",
            paddingLeft: 30,
            paddingRight: 30,
            marginTop: 16,
          }}
        >
          {sides.map((s, i) => (
            <Ribbon
              key={s.profile.player.id}
              player={s.profile.player}
              avatar={avatars[i]}
              width={540}
              size={36}
            />
          ))}
        </div>
        <div
          style={{
            ...row,
            alignItems: "flex-start",
            justifyContent: "center",
            marginTop: 20,
            gap: 30,
          }}
        >
          {side(sides[0], 0)}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              width: 200,
              gap: 4,
            }}
          >
            {lines.map(([label]) => (
              <span
                key={label}
                style={{ fontSize: 18, height: 30, color: base.theme.accent, paddingTop: 5 }}
              >
                {label}
              </span>
            ))}
          </div>
          {side(sides[1], 1)}
        </div>
      </Frame>,
    );
  },
  drawn,
);

type SongRecord = Pick<PlayerProfile["top"][number], "level" | "score" | "accuracy" | "fc">;

// a song's charts, one row each: what they are, a player's records on them, and how everyone does
export const renderSongCard = cached(
  async ({
    song,
    level,
    player,
    records,
    stats,
    theme,
    locale,
  }: {
    song: CatalogSong;
    level: string;
    player?: PlayerName;
    records: SongRecord[];
    stats: LevelStats[];
    theme: Theme;
    locale: Locale;
  }) => {
    const c = messagesOf(locale).discord.card;
    return table({
      theme,
      locale,
      seed: song.id,
      player,
      song: player ? undefined : song.id,
      title: song.title,
      note: [song.artist, song.chapter].filter(Boolean).join(" · "),
      rowHeight: 56,
      columns: [
        { label: "", width: 104 },
        { label: c.noteCount, width: 90 },
        ...(player
          ? [
              { label: c.score, width: 110 },
              { label: c.accuracy, width: 130 },
              { label: c.rks, width: 70 },
            ]
          : []),
        { label: c.players, width: 90 },
        { label: c.average, width: 110 },
        { label: "FC", width: 60 },
        { label: "φ", width: 0 },
      ],
      rows: songLevels(song.id).map((name) => {
        const constant = constantIn(song, name)!;
        const mine = records.find((record) => record.level === name);
        const all = stats.find((stat) => stat.level === name);
        const notes = game().chartStats?.[song.id]?.[LEVELS.indexOf(name)]?.notes;
        return {
          edge: name === level ? LEVEL_COLORS[name] : undefined,
          cells: [
            <Level key="l" level={name} text={`${name} ${constant.toFixed(1)}`} width={92} />,
            notes ?? "-",
            ...(!player
              ? []
              : mine
                ? [
                    score7(mine.score),
                    <span key="a" style={{ ...row, gap: 8 }}>
                      {`${mine.accuracy.toFixed(2)}%`}
                      <RankGlyph score={mine.score} fc={mine.fc} />
                    </span>,
                    chartRks(mine.accuracy, constant).toFixed(2),
                  ]
                : [
                    <span key="u" style={{ color: FAINT, whiteSpace: "nowrap" }}>
                      {c.unplayed}
                    </span>,
                    "",
                    "",
                  ]),
            all?.players ?? 0,
            all?.accuracy ? `${all.accuracy.toFixed(2)}%` : "-",
            all?.fc ?? 0,
            all?.phi ?? 0,
          ],
        };
      }),
    });
  },
  drawn,
);

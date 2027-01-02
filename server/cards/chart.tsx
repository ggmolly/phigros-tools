"use no memo";

import { getQuery, type H3Event, HTTPError } from "nitro/h3";
import sharp from "sharp";
import { catalogSong, constantOf } from "../../src/catalog";
import { MOD_COLORS, MOD_PATHS, multiplierLabel } from "../../src/components/modifiers";
import { avatarUrl, score7 } from "../../src/components/primitives";
import { activeMods } from "../../src/coo";
import { type FanChart, fanDifficulty, fanFile } from "../../src/fancharts";
import { LEVEL_COLORS } from "../../src/modules";
import { CARD_PLACES, type ChartPlays, type Play, type ReplayInfo } from "../../src/plays";
import type { RoomPage } from "../../src/rooms";
import { today } from "../cache";
import { addressOf } from "../client";
import { pngResponse } from "../page";
import { limiter } from "../socket";
import { render } from "./art";
import {
  baseline,
  blurred,
  Chip,
  COVER_H,
  COVER_W,
  column,
  counted,
  coverOf,
  DIM,
  defaultFog,
  drawn,
  ellipsis,
  FAINT,
  Frame,
  Icon,
  Name,
  PANEL,
  Panel,
  Para,
  picture,
  RankGlyph,
  RH,
  Ribbon,
  RW,
  row,
  Slanted,
  Stat,
  type Style,
  slanted,
  TAN,
  TEXT,
} from "./draw";

// `fan` names a fan chart, shown with what the site kept of it
type Fan = FanChart & { file: string };

async function SongCard({
  song: id,
  fan,
  level,
  date,
  note,
  children,
}: {
  song: string;
  fan?: Fan;
  level: string;
  date: Date;
  note?: string;
  children: React.ReactNode;
}) {
  const song = catalogSong(id);
  const cover = fan ? fanFile(fan.file, "cover.jpg") : coverOf(id);
  return (
    <Frame date={date} backdrop={await blurred(cover, "backdrop")}>
      <div style={{ display: "flex", marginTop: 32, paddingLeft: 40, gap: 36 }}>
        {children}
        <div style={{ ...column, width: COVER_W, marginTop: 8 }}>
          <Slanted src={cover} edit="cover" width={COVER_W} height={COVER_H} />
          <span style={{ ...ellipsis, marginTop: 24, fontSize: 38, fontWeight: 500 }}>
            {fan?.title ?? song!.title}
          </span>
          <div style={{ ...row, marginTop: 18, gap: 20 }}>
            <Para
              fill={LEVEL_COLORS[level] ?? LEVEL_COLORS.AT!}
              style={{ height: 40, paddingLeft: 22, paddingRight: 22 }}
            >
              <span style={{ fontSize: 24, fontWeight: 600 }}>
                {level} {fanDifficulty(fan?.difficulty ?? constantOf(song!, level) ?? 0)}
              </span>
            </Para>
            {note && <span style={{ fontSize: 24, color: DIM }}>{note}</span>}
          </div>
        </div>
      </div>
    </Frame>
  );
}

const left: Style = { ...column, gap: 18, width: 644 };

function ReplayCard({ info }: { info: ReplayInfo }) {
  return (
    <div style={left}>
      <Ribbon player={info.player} width={630} size={48} />
      <Para
        fill={PANEL}
        style={{ ...baseline, width: 630, height: 92, marginLeft: 8, paddingLeft: 36 }}
      >
        <span style={{ fontSize: 64, fontWeight: 300, marginTop: 8 }}>{score7(info.total)}</span>
        <RankGlyph score={info.score} fc={info.fc} style={{ fontSize: 52, marginLeft: 20 }} />
      </Para>
      <div style={{ ...baseline, marginLeft: 40, gap: 22 }}>
        <span style={{ fontSize: 30 }}>{info.accuracy.toFixed(2)}%</span>
        <span style={{ fontSize: 20, color: DIM, whiteSpace: "nowrap" }}>
          Max Combo {info.maxcombo}
        </span>
        {info.mods > 0 && (
          <div style={{ display: "flex", alignItems: "center", alignSelf: "center", gap: 6 }}>
            {activeMods(info.mods).map(([, id, , , kind]) => (
              <div
                key={id}
                style={{
                  display: "flex",
                  padding: 4,
                  borderRadius: 5,
                  background: MOD_COLORS[kind],
                }}
              >
                <Icon d={MOD_PATHS[id]} size={26} colour="#06202b" />
              </div>
            ))}
            <span style={{ fontSize: 20, color: DIM, marginLeft: 6 }}>
              {multiplierLabel(info.mods)}
            </span>
          </div>
        )}
      </div>
      <Para
        fill="rgba(20,18,26,.8)"
        style={{ width: 620, height: 80, marginLeft: 2, paddingLeft: 12, paddingRight: 12 }}
      >
        <Stat small label="Perfect" value={info.perfect} />
        <Stat small label="Good" value={info.good} />
        <Stat small label="Bad" value={info.bad} />
        <Stat small label="Miss" value={info.miss} />
      </Para>
    </div>
  );
}

// left to right: the place, the height and the color of the podium in routes/leaderboard.index.tsx
const PODIUM = [
  [1, 190, "#d3dbe6"],
  [0, 220, "#f5f25b"],
  [2, 168, "#e2a877"],
] as const;

type Ranked = Pick<Play, "rank" | "player" | "accuracy" | "score" | "total" | "fc">;
const list: Style = {
  width: 618,
  marginLeft: 4,
  padding: "8px 30px",
  background: "rgba(20,18,26,.8)",
};

function PlayRows({ plays, height }: { plays: Ranked[]; height: number }) {
  return (
    <Panel style={list}>
      {plays.map((play) => (
        <div key={play.rank} style={{ ...row, height, fontSize: 22 }}>
          <span
            style={{
              width: 44,
              fontSize: 17,
              color: PODIUM.find(([place]) => place === play.rank - 1)?.[2] ?? FAINT,
            }}
          >
            {String(play.rank).padStart(2, "0")}
          </span>
          <Name player={play.player} size={22} small={15} style={{ flex: 1, marginRight: 14 }} />
          <span style={{ width: 84, fontSize: 18, color: DIM }}>{play.accuracy.toFixed(2)}%</span>
          <span style={{ width: 112, fontWeight: 300 }}>{score7(play.total)}</span>
          <div style={{ ...row, width: 24, justifyContent: "center" }}>
            <RankGlyph score={play.score} fc={play.fc} />
          </div>
        </div>
      ))}
    </Panel>
  );
}

async function PlaysCard({ plays }: { plays: Play[] }) {
  const avatars = await Promise.all(
    plays.slice(0, PODIUM.length).map((play) => picture(avatarUrl(play.player.avatar), "podium")),
  );
  return (
    <div style={left}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 10, marginLeft: 26 }}>
        {PODIUM.filter(([place]) => plays[place]).map(([place, height, colour]) => {
          const play = plays[place]!;
          const size = place ? 60 : 76;
          return (
            <Para
              key={place}
              fill="linear-gradient(180deg, rgba(40,36,48,.86), rgba(14,12,18,.8))"
              edge={colour}
              style={{
                flexDirection: "column",
                justifyContent: "center",
                width: 198,
                height,
                paddingTop: 14,
                gap: 6,
              }}
            >
              {/* in the slanted corner, like `.podium-place` */}
              <span
                style={{
                  position: "absolute",
                  top: 12,
                  left: (height * TAN) / 2 + 14,
                  color: colour,
                  fontSize: 30,
                  fontWeight: 600,
                  lineHeight: 1,
                }}
              >
                {place + 1}
              </span>
              {avatars[place] && <img alt="" src={avatars[place]} width={size} height={size} />}
              <Name player={play.player} size={20} small={14} style={{ maxWidth: 176 }} />
              <div style={{ ...baseline, gap: 10, fontSize: 26 }}>
                <span style={{ fontWeight: 300 }}>{score7(play.score)}</span>
                <RankGlyph score={play.score} fc={play.fc} />
              </div>
            </Para>
          );
        })}
      </div>
      {plays.length > PODIUM.length && <PlayRows plays={plays.slice(PODIUM.length)} height={32} />}
      {!plays.length && (
        <span style={{ marginLeft: 44, marginTop: 24, fontSize: 30, color: DIM }}>
          No plays yet
        </span>
      )}
    </div>
  );
}

function RoomCard({ page }: { page: RoomPage }) {
  const match = page.matches[0];
  return (
    <div style={left}>
      <span style={{ ...ellipsis, marginLeft: 34, fontSize: 46, fontWeight: 500, lineHeight: 1.2 }}>
        {page.name}
      </span>
      {match ? (
        <PlayRows
          plays={match.plays.map((play) => ({ ...play, fc: play.bad + play.miss === 0 }))}
          height={40}
        />
      ) : page.room ? (
        <Panel style={list}>
          {page.room.players.map(({ player }) => (
            <Name key={player.id} player={player} size={24} small={16} style={{ height: 40 }} />
          ))}
        </Panel>
      ) : (
        <div style={{ ...row, marginLeft: 28 }}>
          <Chip>{counted(page.open?.players ?? 0, "player")}</Chip>
        </div>
      )}
    </div>
  );
}

export const renderReplayCard = drawn("renderReplayCard", (info: ReplayInfo) =>
  render(
    <SongCard song={info.song} fan={info.fan} level={info.level} date={new Date(info.date)}>
      <ReplayCard info={info} />
    </SongCard>,
  ),
);

export const renderPlaysCard = (
  song: string,
  level: string,
  { count, plays }: ChartPlays,
  fan?: Fan,
) => playsCard(song, level, count, plays.slice(0, CARD_PLACES), today(), fan);

const playsCard = drawn(
  "playsCard",
  (song: string, level: string, count: number, shown: Play[], _day: string, fan?: Fan) =>
    render(
      <SongCard
        song={song}
        fan={fan}
        level={level}
        date={new Date()}
        note={count ? counted(count, "player") : undefined}
      >
        <PlaysCard plays={shown} />
      </SongCard>,
    ),
);

export const renderRoomCard = (page: RoomPage) =>
  roomCard({ ...page, matches: page.matches.slice(0, 1), standings: [] }, today());

const roomCard = drawn("roomCard", async (page: RoomPage, _day: string) => {
  const match = page.matches[0];
  const chart = match ?? page.room?.chart;
  const inside = <RoomCard page={page} />;
  return render(
    chart && catalogSong(chart.song) ? (
      <SongCard
        song={chart.song}
        level={chart.level}
        date={new Date(match?.date ?? Date.now())}
        note={
          chart.mods
            ? `${activeMods(chart.mods)
                .map(([, id]) => id)
                .join(" ")} ${multiplierLabel(chart.mods)}`
            : undefined
        }
      >
        {inside}
      </SongCard>
    ) : (
      <Frame date={new Date()} backdrop={await defaultFog()}>
        <div style={{ display: "flex", marginTop: 32, paddingLeft: 40 }}>{inside}</div>
      </Frame>
    ),
  );
});

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function Bar({
  left,
  top,
  width,
  height,
  fill,
}: Record<"left" | "top" | "width" | "height", number> & { fill: string }) {
  return (
    <div
      style={{
        position: "absolute",
        left,
        top,
        width,
        height,
        background: fill,
        clipPath: slanted(width, height),
      }}
    />
  );
}

export const renderChartMoment = drawn(
  "renderChartMoment",
  async (base: string, t: number, length: number) => {
    const p = length > 0 ? t / length : 0;
    const [x, track, thumb] = [128, 944, 30];
    const filled = Math.max(14, track * p);
    const time: Style = {
      display: "flex",
      position: "absolute",
      top: 582,
      width: 64,
      fontSize: 24,
      fontWeight: 500,
    };
    const overlay = await render(
      <div style={{ display: "flex", width: RW, height: RH, ...TEXT, fontWeight: 500 }}>
        <div style={{ ...time, left: 56 }}>{mmss(t)}</div>
        <Bar left={x} top={596} width={track} height={14} fill="rgba(0,0,0,0.55)" />
        <Bar left={x} top={596} width={filled} height={14} fill="rgba(255,255,255,0.3)" />
        <Bar left={x + (track - thumb) * p} top={589} width={thumb} height={28} fill="#fff" />
        <div
          style={{
            ...time,
            left: 1086,
            justifyContent: "flex-end",
            color: "rgba(255,255,255,0.66)",
          }}
        >
          {mmss(length)}
        </div>
      </div>,
      { width: RW, height: RH },
    );
    return sharp(base)
      .composite([{ input: overlay }])
      .png()
      .toBuffer();
  },
);

// link previews ask for a few moments of a chart, one per second asked
const moments = limiter({ moment: 30 });

// the response of a chart's link preview (og/chart and og/custom): its card `base` at the second ?t= asks
export async function chartMomentResponse(event: H3Event, base: string, length: number) {
  const requested = Math.floor(Number(getQuery(event).t));
  const t = Number.isFinite(requested) ? Math.min(Math.max(requested, 0), Math.floor(length)) : 0;
  if (t && moments(addressOf(event.req), "moment")) throw HTTPError.status(429);
  return pngResponse(
    await renderChartMoment(base, t, length),
    "public, max-age=86400, stale-while-revalidate=604800",
  );
}

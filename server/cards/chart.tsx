"use no memo";

import { getQuery, type H3Event, HTTPError } from "nitro/h3";
import sharp from "sharp";
import { catalogSong, constantOf } from "../../src/catalog";
import { MOD_COLORS, MOD_PATHS, multiplierLabel } from "../../src/components/modifiers";
import { avatarUrl, score7 } from "../../src/components/primitives";
import { type FanChart, fanDifficulty, fanFile } from "../../src/fancharts";
import { activeMods } from "../../src/modifiers";
import { LEVEL_COLORS } from "../../src/modules";
import { CARD_PLACES, type ChartPlays, type Play, type ReplayInfo } from "../../src/plays";
import type { RoomPage } from "../../src/rooms";
import { cached, today } from "../cache";
import { addressOf } from "../client";
import { DRAWN, jpegResponse } from "../page";
import { limiter } from "../socket";
import {
  baseline,
  Chip,
  COVER_H,
  COVER_W,
  counted,
  DIM,
  defaultFog,
  draw,
  drawn,
  ellipsis,
  FAINT,
  Frame,
  Icon,
  Para,
  picture,
  RankGlyph,
  RH,
  Ribbon,
  RW,
  render,
  row,
  Stat,
  type Style,
  slanted,
  TAN,
  TEXT,
  tag,
} from "./draw";

// `fan` names a fan chart, shown with what the site kept of it
type Fan = FanChart & { file: string };

function SongCard({
  song: id,
  fan,
  level,
  date,
  backdrop,
  cover,
  note,
  children,
}: {
  song: string;
  fan?: Fan;
  level: string;
  date: Date;
  backdrop?: string;
  cover?: string;
  note?: string;
  children: React.ReactNode;
}) {
  const song = catalogSong(id);
  return (
    <Frame date={date} backdrop={backdrop}>
      <div style={{ display: "flex", marginTop: 32, paddingLeft: 40, gap: 36 }}>
        {children}
        <div style={{ display: "flex", flexDirection: "column", width: COVER_W, marginTop: 8 }}>
          {cover && (
            <img
              src={cover}
              alt=""
              width={COVER_W}
              height={COVER_H}
              style={{ clipPath: slanted(COVER_W, COVER_H) }}
            />
          )}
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

const column: Style = { display: "flex", flexDirection: "column", gap: 18, width: 644 };

function ReplayCard({ info, avatar }: { info: ReplayInfo; avatar?: string }) {
  return (
    <div style={column}>
      <Ribbon player={info.player} avatar={avatar} width={630} size={48} />
      <Para
        fill="rgba(8,4,12,.6)"
        style={{ ...baseline, width: 630, height: 92, marginLeft: 8, paddingLeft: 36 }}
      >
        <span style={{ fontSize: 64, fontWeight: 300, marginTop: 8 }}>{score7(info.total)}</span>
        <span style={{ fontSize: 52, marginLeft: 20 }}>
          <RankGlyph score={info.score} fc={info.fc} />
        </span>
      </Para>
      <div style={{ ...baseline, marginLeft: 40, gap: 22 }}>
        <span style={{ fontSize: 30 }}>{info.accuracy.toFixed(2)}%</span>
        <span style={{ fontSize: 20, color: DIM }}>Max Combo {info.maxcombo}</span>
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

// left to right: the place, the height and the colour of `.podium` in leaderboard.css
const PODIUM = [
  [1, 190, "#d3dbe6"],
  [0, 220, "#f5f25b"],
  [2, 168, "#e2a877"],
] as const;

type Ranked = Pick<Play, "rank" | "player" | "accuracy" | "score" | "total" | "fc">;
const list: Style = {
  flexDirection: "column",
  alignItems: "stretch",
  width: 618,
  marginLeft: 4,
  padding: "8px 30px",
};

function PlayRows({ plays, height }: { plays: Ranked[]; height: number }) {
  return (
    <Para fill="rgba(20,18,26,.8)" style={list}>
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
          <div style={{ ...baseline, flex: 1 }}>
            <span style={{ ...ellipsis, maxWidth: 250 }}>{play.player.name}</span>
            <span style={{ fontSize: 15, color: FAINT }}>{tag(play.player)}</span>
          </div>
          <span style={{ width: 84, fontSize: 18, color: DIM }}>{play.accuracy.toFixed(2)}%</span>
          <span style={{ width: 112, fontWeight: 300 }}>{score7(play.total)}</span>
          <div style={{ ...row, width: 24, justifyContent: "center" }}>
            <RankGlyph score={play.score} fc={play.fc} />
          </div>
        </div>
      ))}
    </Para>
  );
}

function PlaysCard({ plays, avatars }: { plays: Play[]; avatars: (string | undefined)[] }) {
  return (
    <div style={column}>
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
              {avatars[place] && <img src={avatars[place]} alt="" width={size} height={size} />}
              <div style={{ ...baseline, maxWidth: 176 }}>
                <span style={{ ...ellipsis, fontSize: 20 }}>{play.player.name}</span>
                <span style={{ fontSize: 14, color: FAINT }}>{tag(play.player)}</span>
              </div>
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
    <div style={column}>
      <span style={{ ...ellipsis, marginLeft: 34, fontSize: 46, fontWeight: 500, lineHeight: 1.2 }}>
        {page.name}
      </span>
      {match ? (
        <PlayRows
          plays={match.plays.map((play) => ({ ...play, fc: play.bad + play.miss === 0 }))}
          height={40}
        />
      ) : page.room ? (
        <Para fill="rgba(20,18,26,.8)" style={list}>
          {page.room.players.map(({ player }) => (
            <div key={player.id} style={{ ...baseline, height: 40, fontSize: 24 }}>
              <span style={{ ...ellipsis, maxWidth: 420 }}>{player.name}</span>
              <span style={{ fontSize: 16, color: FAINT }}>{tag(player)}</span>
            </div>
          ))}
        </Para>
      ) : (
        <div style={{ ...row, marginLeft: 28 }}>
          <Chip>{counted(page.open?.players ?? 0, "player")}</Chip>
        </div>
      )}
    </div>
  );
}

async function coverImages(song: string, fan?: Fan) {
  const cover = fan ? fanFile(fan.file, "cover.jpg") : `/covers/${encodeURIComponent(song)}.avif`;
  const [backdrop, shown] = await Promise.all([
    picture(cover, "backdrop"),
    picture(cover, "cover"),
  ]);
  return { backdrop: backdrop ?? (await defaultFog()), cover: shown };
}

export const renderReplayCard = cached(async (info: ReplayInfo) => {
  const [covers, avatar] = await Promise.all([
    coverImages(info.song, info.fan),
    picture(avatarUrl(info.player.avatar), "avatar"),
  ]);
  return render(
    <SongCard
      song={info.song}
      fan={info.fan}
      level={info.level}
      date={new Date(info.date)}
      {...covers}
    >
      <ReplayCard info={info} avatar={avatar} />
    </SongCard>,
  );
}, drawn);

export const renderPlaysCard = (
  song: string,
  level: string,
  { count, plays }: ChartPlays,
  fan?: Fan,
) => playsCard(song, level, count, plays.slice(0, CARD_PLACES), today(), fan);

const playsCard = cached(
  async (song: string, level: string, count: number, shown: Play[], _day: string, fan?: Fan) => {
    const [covers, avatars] = await Promise.all([
      coverImages(song, fan),
      Promise.all(
        shown
          .slice(0, PODIUM.length)
          .map((play) => picture(avatarUrl(play.player.avatar), "podium")),
      ),
    ]);
    return render(
      <SongCard
        song={song}
        fan={fan}
        level={level}
        date={new Date()}
        note={count ? counted(count, "player") : undefined}
        {...covers}
      >
        <PlaysCard plays={shown} avatars={avatars} />
      </SongCard>,
    );
  },
  drawn,
);

export const renderRoomCard = (page: RoomPage) =>
  roomCard({ ...page, matches: page.matches.slice(0, 1), standings: [] }, today());

const roomCard = cached(async (page: RoomPage, _day: string) => {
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
        {...(await coverImages(chart.song))}
      >
        {inside}
      </SongCard>
    ) : (
      <Frame date={new Date()} backdrop={await defaultFog()}>
        <div style={{ display: "flex", marginTop: 32, paddingLeft: 40 }}>{inside}</div>
      </Frame>
    ),
  );
}, drawn);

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

export const renderChartMoment = cached(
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
    const overlay = await draw(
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
      .composite([{ input: await overlay.png().toBuffer() }])
      .jpeg({ quality: 84, ...DRAWN })
      .toBuffer();
  },
  { always: true, ttl: 0, max: 256 },
);

// link previews ask for a few moments of a chart, one per second asked
const moments = limiter({ moment: 30 });

// the response of a chart's link preview (og/chart and og/custom): its card `base` at the second ?t= asks
export async function chartMomentResponse(event: H3Event, base: string, length: number) {
  const requested = Math.floor(Number(getQuery(event).t));
  const t = Number.isFinite(requested) ? Math.min(Math.max(requested, 0), Math.floor(length)) : 0;
  if (t && moments(addressOf(event.req), "moment")) throw HTTPError.status(429);
  return jpegResponse(
    await renderChartMoment(base, t, length),
    "public, max-age=86400, stale-while-revalidate=604800",
  );
}

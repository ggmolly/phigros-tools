"use no memo";

import sharp, { type Sharp } from "sharp";
import { catalogChartTotals } from "../../src/catalog";
import { avatarUrl } from "../../src/components/primitives";
import { type ChartMetric, calculateRanking, type RankingResult, songsOf } from "../../src/metrics";
import { countLevels, LEVEL_COLORS, LEVELS, type SongRecord } from "../../src/modules";
import { DEFAULT_PALETTE } from "../../src/palettes";
import { CARDS, type PlayerName, type PlayerProfile } from "../../src/plays";
import { type Ban, permanent } from "../../src/punishments";
import { songPalette } from "../../src/song-palettes";
import { cached, today } from "../cache";
import {
  baseline,
  DIM,
  draw,
  drawn,
  ellipsis,
  FAINT,
  Frame,
  fogOf,
  Para,
  type Picture,
  picture,
  RankGlyph,
  Ribbon,
  row,
  Stat,
  TEXT,
} from "./draw";

const { width: W, height: H } = CARDS.player;

function Score({ value }: { value: number }) {
  return (
    <Para fill="rgba(8,4,12,.55)" style={{ width: 730, height: 176, marginLeft: 12 }}>
      <Para
        fill="#fff"
        style={{ width: 170, height: "100%", marginLeft: 24, justifyContent: "center" }}
      >
        <span style={{ color: "#000", fontSize: 52, fontWeight: 500 }}>RKS</span>
      </Para>
      <span style={{ marginLeft: 40, fontSize: 150, fontWeight: 300 }}>{value.toFixed(3)}</span>
    </Para>
  );
}

function LevelCount({ level, cleared, total }: { level: string; cleared: number; total: number }) {
  return (
    <div style={row}>
      <Para
        fill={cleared ? "#fff" : "rgba(255,255,255,.45)"}
        style={{ width: 70, height: 46, justifyContent: "center" }}
      >
        <span style={{ color: "#000", fontSize: 26, fontWeight: 500 }}>{level}</span>
      </Para>
      <div style={{ ...baseline, marginLeft: 14 }}>
        <span style={{ fontSize: 28 }}>{cleared}</span>
        <span style={{ fontSize: 16, color: DIM }}>/{total}</span>
      </div>
    </div>
  );
}

function BestRow({ chart, index }: { chart: ChartMetric; index: number }) {
  const selected = index === 0;
  return (
    <Para
      fill={selected ? "rgba(0,0,0,.72)" : "transparent"}
      style={{ height: 62, marginLeft: 10, paddingLeft: 26, paddingRight: 6 }}
    >
      <span style={{ width: 44, fontSize: 18, color: FAINT }}>
        {String(index + 1).padStart(2, "0")}
      </span>
      <span style={{ ...ellipsis, width: 300, fontSize: 28 }}>{chart.title}</span>
      <Para
        fill={LEVEL_COLORS[chart.level]!}
        style={{ width: 54, height: 28, marginLeft: 18, justifyContent: "center" }}
      >
        <span style={{ fontSize: 16, fontWeight: 600 }}>{chart.level}</span>
      </Para>
      <div style={{ ...row, width: 60, marginLeft: 18, justifyContent: "center", fontSize: 34 }}>
        <RankGlyph score={chart.score} fc={chart.fc} />
      </div>
      <Para
        fill={selected ? "#fff" : "transparent"}
        style={{ width: 138, height: "100%", marginLeft: "auto", justifyContent: "center" }}
      >
        <span style={{ fontSize: 32, color: selected ? "#000" : "#fff" }}>
          {chart.rks.toFixed(2)}
        </span>
      </Para>
    </Para>
  );
}

function BestCharts({ ranking }: { ranking: RankingResult }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width: 700, gap: 4 }}>
      <Para
        fill="rgba(6,3,8,.8)"
        style={{ ...baseline, height: 64, paddingLeft: 38, paddingTop: 16 }}
      >
        <span style={{ fontSize: 34 }}>Best Charts</span>
        <span style={{ fontSize: 20, color: "rgba(255,255,255,.66)", marginLeft: 20 }}>
          {ranking.ruleset === "b30" ? "B27 + 3 Phi" : "B19 + 1 Phi"}
        </span>
      </Para>
      <div style={{ height: 16 }} />
      {ranking.best.slice(0, 8).map((chart, index) => (
        <BestRow key={chart.key} chart={chart} index={index} />
      ))}
      {!ranking.best.length && (
        <span style={{ marginLeft: 38, fontSize: 26, color: "rgba(255,255,255,.66)" }}>
          No ranked charts yet
        </span>
      )}
    </div>
  );
}

function InfoCard({
  player,
  ranking,
  songs,
  backdrop,
  avatar,
  banned,
}: {
  player: PlayerName;
  ranking: RankingResult;
  songs: Pick<SongRecord, "fc" | "levels">[];
  backdrop: Picture;
  avatar?: Picture;
  banned: boolean;
}) {
  const counts = countLevels(songs);
  const played = songs.reduce((sum, song) => sum + song.levels.filter(Boolean).length, 0);
  const total = (key: "fc" | "phi") => counts.reduce((sum, count) => sum + count[key], 0);
  return (
    <Frame date={new Date()} backdrop={backdrop} width={W} height={H}>
      <div style={{ display: "flex", marginTop: 54, paddingLeft: 40, gap: 54 }}>
        {/* Each block steps right as it goes down, following the skew. */}
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <Ribbon player={player} avatar={avatar} struck={banned} />
          <Score value={ranking.rankingScore} />
          <Para
            fill="rgba(20,18,26,.78)"
            style={{
              width: 716,
              height: 118,
              marginLeft: 24,
              marginTop: 4,
              paddingLeft: 3,
              paddingRight: 5,
            }}
          >
            <Stat label="Charts Played" value={played} />
            <Stat label="Full Combo" value={total("fc")} total={played} />
            <Stat label="Phi" value={total("phi")} total={played} />
          </Para>
          <div
            style={{
              ...row,
              width: 704,
              marginLeft: 36,
              marginTop: 12,
              justifyContent: "space-between",
            }}
          >
            {LEVELS.map((level, index) => (
              <LevelCount
                key={level}
                level={level}
                cleared={counts[index]!.cleared}
                total={catalogChartTotals[index]!}
              />
            ))}
          </div>
        </div>
        <BestCharts ranking={ranking} />
      </div>
    </Frame>
  );
}

type Top = Pick<PlayerProfile["top"][number], "song" | "level" | "score" | "accuracy" | "fc">;

const BAND = 132;
const BANNED_RED = "#e5484d"; // BANNED of src/punishments.ts

// drawn in color over a banned player's gray card, where its footer was
function BannedBand({ ban, width }: { ban: Ban; width: number }) {
  const until = permanent(ban)
    ? "Permanently"
    : `Until ${new Date(ban.expires).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" })}`;
  return (
    <div
      style={{
        ...row,
        ...TEXT,
        width,
        height: BAND,
        paddingLeft: 64,
        paddingRight: 64,
        gap: 40,
        background: BANNED_RED,
      }}
    >
      <span style={{ fontSize: 76, fontWeight: 600, letterSpacing: 6 }}>BANNED</span>
      <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
        <span style={{ fontSize: 34, fontWeight: 500 }}>{until}</span>
        <span style={{ ...ellipsis, fontSize: 28 }}>{ban.message || "No reason was given"}</span>
      </div>
    </div>
  );
}

// a card with a footer lower than the band grows by what's missing
export async function bannedCard(card: Sharp, ban: Ban, footer = BAND) {
  const { width, height } = await card.metadata();
  const [grey, band] = await Promise.all([
    card.grayscale().toColourspace("srgb").png().toBuffer(),
    draw(<BannedBand ban={ban} width={width} />, { width, height: BAND }).then((b) =>
      b.png().toBuffer(),
    ),
  ]);
  return sharp(grey)
    .extend({ bottom: BAND - footer })
    .composite([{ input: band, top: height - footer, left: 0 }])
    .png()
    .toBuffer();
}

export const renderPlayerCard = (profile: PlayerProfile) =>
  playerCard(
    profile.player,
    profile.background,
    profile.top
      .filter((play) => play.status !== "declared")
      .map(({ song, level, score, accuracy, fc }) => ({ song, level, score, accuracy, fc })),
    profile.punishment,
    today(),
  );

// a banned player's is gray with their name struck, as their page, under a band saying so
const playerCard = cached(
  async (player: PlayerName, background: string, top: Top[], ban: Ban | null, _day: string) => {
    const songs = songsOf(top);
    const ranking = calculateRanking({ songs }, "b30");
    const palette =
      songPalette(background) ??
      (ranking.best[0] && songPalette(ranking.best[0].songId)) ??
      DEFAULT_PALETTE;
    const [backdrop, avatar] = await Promise.all([
      fogOf(palette, W, H),
      picture(avatarUrl(player.avatar), "avatar"),
    ]);
    const card = await draw(
      <InfoCard
        player={player}
        ranking={ranking}
        songs={songs}
        backdrop={backdrop}
        avatar={avatar}
        banned={!!ban}
      />,
      CARDS.player,
    );
    return ban ? bannedCard(card, ban) : card.png().toBuffer();
  },
  drawn,
);

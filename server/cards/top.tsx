"use no memo";

import { avatarUrl, score7 } from "../../src/components/primitives";
import type { PlayerName } from "../../src/plays";
import { cached } from "../cache";
import { WORDS } from "../interactions/words";
import {
  DIM,
  drawn,
  ellipsis,
  FAINT,
  Frame,
  Img,
  Level,
  Para,
  type Picture,
  picture,
  RankGlyph,
  Ribbon,
  Rks,
  render,
  row,
  Slanted,
} from "./draw";
import { Mods } from "./grid";
import { backdropOf, Stars, type Theme } from "./theme";

export interface TopPlay {
  title: string;
  // a fan chart's charter and site
  sub?: string;
  // a fan chart's plate: Fan, or its custom chapter's badge
  tag?: string;
  level: string;
  constant: number;
  score: number;
  accuracy: number;
  fc: boolean;
  rks: number;
  // with modifiers its worth is the chart's constant times what they make of it
  mods: number;
  // what it adds to the player's points
  points: number;
  cover?: string;
}

export interface TopInput {
  layout: "podium" | "table" | "classic";
  theme: Theme;
  player: PlayerName;
  points: number;
  pointsRank: number | null;
  rks: number;
  plays: TopPlay[];
  // the points of the game's charts, then of each kind of fan chart
  sources: { name: string; points: number }[];
}

// the plates of ranks.css
const TAGS: Record<string, string> = {
  Nostalgia: "#c9b48a",
  Removed: "#8a8a8a",
  Fools: "#ff8fc8",
};
const tagColour = (tag: string) => TAGS[tag] ?? "#fff";
const PODIUM = ["#f5c94a", "#d8dde6", "#d0905a"];
const PANEL = "rgba(8,4,12,.62)";
// a panel's fixed lean, so a tall one leans no more than a short one
const LEAN = 18;

const Tag = ({ tag }: { tag?: string }) =>
  tag ? (
    <Para
      fill={tagColour(tag)}
      style={{ width: 76, height: 28, justifyContent: "center", flexShrink: 0 }}
    >
      <span style={{ fontSize: 15, fontWeight: 600, color: "#000" }}>{tag}</span>
    </Para>
  ) : null;

const Chart = ({ play, width = 88 }: { play: TopPlay; width?: number }) => (
  <Level level={play.level} text={`${play.level} ${play.constant.toFixed(1)}`} width={width} />
);

const Points = ({ value, height }: { value: number; height: number }) => (
  <div style={{ ...row }}>
    <Para fill="#fff" style={{ height, paddingLeft: 22, paddingRight: 22 }}>
      <span style={{ color: "#000", fontSize: height * 0.34, fontWeight: 600 }}>
        {WORDS.card.points}
      </span>
    </Para>
    <Para fill="rgba(0,0,0,.72)" style={{ height, paddingLeft: 24, paddingRight: 30 }}>
      <span style={{ fontSize: height * 0.72, fontWeight: 300 }}>{Math.round(value)}</span>
    </Para>
  </div>
);

const Standing = ({ input, height }: { input: TopInput; height: number }) => (
  <div style={{ ...row, gap: 20 }}>
    <Points value={input.points} height={height} />
    {input.pointsRank !== null && (
      <span style={{ fontSize: height * 0.5, color: DIM }}>#{input.pointsRank}</span>
    )}
    <Rks value={input.rks} label={WORDS.card.rks} height={Math.round(height * 0.7)} />
  </div>
);

const colourOf = (input: TopInput, name: string) =>
  name === WORDS.card.official ? input.theme.accent : tagColour(name);

// each source's share of the points as a slice, clockwise from the top
function Pie({ input, size }: { input: TopInput; size: number }) {
  const r = size / 2;
  const point = (turn: number) =>
    `${(r + r * Math.sin(turn * 2 * Math.PI)).toFixed(2)} ${(r - r * Math.cos(turn * 2 * Math.PI)).toFixed(2)}`;
  let from = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      {input.sources.map(({ name, points }) => {
        const share = points / input.points;
        const to = from + share;
        // a lone source is the whole circle, which one arc can't draw
        const d =
          share > 0.9999
            ? `M${r} 0 A${r} ${r} 0 1 1 ${r - 0.01} 0 Z`
            : `M${r} ${r} L${point(from)} A${r} ${r} 0 ${share > 0.5 ? 1 : 0} 1 ${point(to)} Z`;
        from = to;
        return <path key={name} d={d} fill={colourOf(input, name)} />;
      })}
    </svg>
  );
}

const Legend = ({ input }: { input: TopInput }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
    {input.sources.map(({ name, points }) => (
      <div key={name} style={{ ...row, gap: 10, fontSize: 18 }}>
        <div style={{ width: 12, height: 12, background: colourOf(input, name) }} />
        <span style={{ color: DIM }}>{name}</span>
        <span style={{ marginLeft: "auto" }}>{Math.round(points)}</span>
      </div>
    ))}
  </div>
);

// the sources side by side in one bar, for the wide headers
const Split = ({ input, width }: { input: TopInput; width: number }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 8, width }}>
    <div style={{ display: "flex", height: 14, width }}>
      {input.sources.map(({ name, points }) => (
        <div
          key={name}
          style={{ width: (points / input.points) * width, background: colourOf(input, name) }}
        />
      ))}
    </div>
    <div style={{ ...row, justifyContent: "space-between", fontSize: 18 }}>
      {input.sources.map(({ name, points }) => (
        <div key={name} style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ color: DIM }}>{name}</span>
          <span>{Math.round(points)}</span>
        </div>
      ))}
    </div>
  </div>
);

const Summary = ({
  input,
  avatar,
  width,
}: {
  input: TopInput;
  avatar?: Picture;
  width: number;
}) => (
  <div style={{ display: "flex", gap: 28, paddingLeft: 40, width }}>
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Ribbon player={input.player} avatar={avatar} width={620} size={44} />
      <Standing input={input} height={56} />
    </div>
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 10 }}>
      <span style={{ fontSize: 26 }}>{WORDS.card.topPlays}</span>
      <Split input={input} width={Math.min(560, width - 728)} />
    </div>
  </div>
);

function Tile({ play, place, cover }: { play: TopPlay; place: number; cover?: Picture }) {
  return (
    <Para fill={PANEL} style={{ width: 500, height: 112 }}>
      {cover ? <Slanted src={cover} width={150} height={112} /> : <div style={{ width: 150 }} />}
      <div style={{ display: "flex", flexDirection: "column", marginLeft: 16, gap: 6, width: 294 }}>
        <div style={{ ...row, gap: 8 }}>
          <span style={{ fontSize: 16, color: FAINT, flexShrink: 0 }}>#{place}</span>
          <span style={{ ...ellipsis, fontSize: 20 }}>{play.title}</span>
        </div>
        <div style={{ ...row, gap: 10 }}>
          <Tag tag={play.tag} />
          <Chart play={play} />
          <span style={{ fontSize: 22 }}>
            <RankGlyph score={play.score} fc={play.fc} />
          </span>
          <span style={{ fontSize: 26, fontWeight: 300, marginLeft: "auto" }}>
            {play.rks.toFixed(2)}
          </span>
        </div>
        <div style={{ ...row, gap: 10, fontSize: 15, color: DIM }}>
          <span>{score7(play.score)}</span>
          <span>{play.accuracy.toFixed(2)}%</span>
          <Mods mods={play.mods} />
          <span style={{ color: PODIUM[0], marginLeft: "auto" }}>+{Math.round(play.points)}</span>
        </div>
      </div>
    </Para>
  );
}

function TableRow({ play, place, cover }: { play: TopPlay; place: number; cover?: Picture }) {
  const cell = { fontSize: 18, flexShrink: 0 } as const;
  return (
    <div
      style={{
        ...row,
        height: 52,
        gap: 12,
        paddingRight: 16,
        background: place % 2 ? "rgba(8,4,12,.6)" : "rgba(8,4,12,.35)",
      }}
    >
      <span style={{ ...cell, width: 44, color: FAINT, textAlign: "right" }}>{place}</span>
      <div style={{ ...row, gap: 6, width: 152, flexShrink: 0, justifyContent: "flex-end" }}>
        <Tag tag={play.tag} />
        <Level level={play.level} width={56} />
      </div>
      {cover ? <Slanted src={cover} width={80} height={45} /> : <div style={{ width: 80 }} />}
      <div style={{ display: "flex", flexDirection: "column", flex: 1, width: 0 }}>
        <span style={{ ...ellipsis, fontSize: 19 }}>{play.title}</span>
        {play.sub && <span style={{ ...ellipsis, fontSize: 14, color: FAINT }}>{play.sub}</span>}
      </div>
      <Mods mods={play.mods} />
      <span style={{ ...cell, width: 92 }}>{score7(play.score)}</span>
      <span style={{ ...cell, width: 82, color: DIM }}>{play.accuracy.toFixed(2)}%</span>
      <span style={{ ...cell, width: 26, fontSize: 22 }}>
        <RankGlyph score={play.score} fc={play.fc} />
      </span>
      <span style={{ ...cell, width: 60, fontSize: 21, textAlign: "right" }}>
        {play.rks.toFixed(2)}
      </span>
      <span style={{ ...cell, width: 62, color: PODIUM[0], textAlign: "right" }}>
        +{Math.round(play.points)}
      </span>
    </div>
  );
}

function Podium({ play, place, cover }: { play: TopPlay; place: number; cover?: Picture }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: 360,
        height: 330,
        flexShrink: 0,
        background: PANEL,
        clipPath: `polygon(${LEAN}px 0, 100% 0, calc(100% - ${LEAN}px) 100%, 0 100%)`,
      }}
    >
      <div style={{ height: 4, background: PODIUM[place - 1] }} />
      {cover ? (
        <Img src={cover} width={360} height={176} style={{ objectFit: "cover" }} />
      ) : (
        <div style={{ height: 176 }} />
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "10px 34px" }}>
        <span style={{ ...ellipsis, fontSize: 21 }}>{play.title}</span>
        <div style={{ ...row, gap: 8 }}>
          <Tag tag={play.tag} />
          <Chart play={play} />
          <span style={{ fontSize: 16, color: DIM }}>{play.accuracy.toFixed(2)}%</span>
          <Mods mods={play.mods} />
        </div>
        <div style={{ ...row, gap: 10 }}>
          <span style={{ fontSize: 34, fontWeight: 300 }}>{play.rks.toFixed(2)}</span>
          <span style={{ fontSize: 22, color: PODIUM[0], marginLeft: "auto" }}>
            +{Math.round(play.points)}
          </span>
        </div>
      </div>
    </div>
  );
}

function ShortRow({ play, place, cover }: { play: TopPlay; place: number; cover?: Picture }) {
  return (
    <div style={{ ...row, height: 44, gap: 10, borderBottom: "1px solid rgba(255,255,255,.08)" }}>
      <span style={{ fontSize: 16, color: FAINT, width: 30, textAlign: "right" }}>{place}</span>
      {cover ? <Slanted src={cover} width={64} height={36} /> : <div style={{ width: 64 }} />}
      <span style={{ ...ellipsis, fontSize: 18, flex: 1, width: 0 }}>{play.title}</span>
      <Mods mods={play.mods} />
      <Tag tag={play.tag} />
      <Level level={play.level} width={52} />
      <span style={{ fontSize: 19, width: 56, textAlign: "right" }}>{play.rks.toFixed(2)}</span>
      <span style={{ fontSize: 17, width: 54, color: PODIUM[0], textAlign: "right" }}>
        +{Math.round(play.points)}
      </span>
    </div>
  );
}

// how many plays each layout shows
export const TOP_SHOWN = { podium: 20, table: 30, classic: 30 };
const WIDTH = { podium: 1200, table: 1200, classic: 1600 };

export const renderTopCard = cached(async (input: TopInput) => {
  const { layout, theme, player, plays } = input;
  const width = WIDTH[layout];
  const [backdrop, avatar, covers] = await Promise.all([
    backdropOf(theme, width),
    picture(avatarUrl(player.avatar), "avatar"),
    Promise.all(plays.map((play) => (play.cover ? picture(play.cover, "tile") : undefined))),
  ]);
  const podium = plays.slice(0, 3);
  const rest = plays.slice(3);
  // the rows end under the second card's corner and the panel sits under the third, as the cards lean
  const height = {
    podium: 96 + 32 + 104 + 24 + 72 + 24 + 330 + 24 + Math.max(rest.length * 45, 190) + 110,
    table: 96 + 40 + 190 + plays.length * 52 + 80,
    classic: 96 + 40 + 200 + Math.ceil(plays.length / 3) * 128 + 80,
  }[layout];
  return render(
    <Frame date={new Date()} backdrop={backdrop} width={width} height={height}>
      {theme.stars && <Stars seed={player.id} width={width} height={height} />}
      {layout === "podium" ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 24,
            marginTop: 32,
            paddingLeft: 40,
          }}
        >
          <Ribbon player={player} avatar={avatar} width={740} size={44} />
          <Standing input={input} height={72} />
          <div style={{ display: "flex", gap: 20 }}>
            {podium.map((play, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: plays are drawn once in this order
              <Podium key={i} play={play} place={i + 1} cover={covers[i]} />
            ))}
          </div>
          <div style={{ display: "flex", gap: 38 }}>
            <div style={{ display: "flex", flexDirection: "column", width: 722 }}>
              {rest.map((play, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: plays are drawn once in this order
                <ShortRow key={i} play={play} place={i + 4} cover={covers[i + 3]} />
              ))}
            </div>
            <div
              style={{
                ...row,
                width: 342,
                gap: 24,
                padding: 24,
                alignSelf: "flex-start",
                flexShrink: 0,
                background: PANEL,
              }}
            >
              <Pie input={input} size={120} />
              <Legend input={input} />
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 20, marginTop: 32 }}>
          <Summary input={input} avatar={avatar} width={width} />
          {layout === "table" ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                paddingLeft: 40,
                paddingRight: 40,
              }}
            >
              {plays.map((play, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: plays are drawn once in this order
                <TableRow key={i} play={play} place={i + 1} cover={covers[i]} />
              ))}
            </div>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16, paddingLeft: 40, width }}>
              {plays.map((play, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: plays are drawn once in this order
                <Tile key={i} play={play} place={i + 1} cover={covers[i]} />
              ))}
            </div>
          )}
        </div>
      )}
    </Frame>,
    { width, height },
  );
}, drawn);

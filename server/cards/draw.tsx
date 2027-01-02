// takumi calls the cards' components as plain functions outside React, so the React Compiler must not add hooks
"use no memo";

import { mkdirSync, readFileSync } from "node:fs";
import { Renderer } from "@takumi-rs/core";
import { fromJsx } from "@takumi-rs/helpers/jsx";
import { RedisClient } from "bun";
import sharp, { type Sharp } from "sharp";
import { canonicalSongId } from "../../src/catalog";
import { avatarUrl, challengeRank, rankOf } from "../../src/components/primitives";
import { game } from "../../src/game";
import { LEVEL_COLORS } from "../../src/modules";
import { DEFAULT_PALETTE, FOG_LAYOUT } from "../../src/palettes";
import { CARDS, type PlayerName, tagNumber } from "../../src/plays";
import { SITE } from "../../src/site";
import { cached, DAY } from "../cache";
import { siteFile } from "../files";
import { WORDS } from "../interactions/words";
import { build, log } from "../log";
import { askArt } from "./art";

export const { width: RW, height: RH } = CARDS.replay;
export const TAN = 0.25; // same slope as --skew in style.css
const SKEW = `skewX(${(-Math.atan(TAN) * 180) / Math.PI}deg)`;
export const DIM = "rgba(255,255,255,.7)";
export const FAINT = "rgba(255,255,255,.45)";
const RIBBON = 104; // profile ribbon height; the avatar tile is cut to it

export type Style = React.CSSProperties;
export interface Size {
  width: number;
  height: number;
}

export const row: Style = { display: "flex", alignItems: "center" };
export const column: Style = { display: "flex", flexDirection: "column" };
export const baseline: Style = { display: "flex", alignItems: "baseline", lineHeight: 1 };
// hidden overflow cuts at the line box, so it's tall enough for the tails of g, p and y
export const ellipsis: Style = {
  overflow: "hidden",
  lineHeight: 1.3,
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
};

export const FONT_FAMILY =
  "Saira, Phi, DejaVu Sans, Noto Sans SC, Noto Sans KR, Noto Sans Armenian";
export const MONO = "JetBrains Mono";
export const TEXT: Style = { color: "#fff", fontFamily: FONT_FAMILY, fontWeight: 400 };

// a box as wide and high as given with its sides following the skew
export const slanted = (width: number, height: number) =>
  `polygon(${height * TAN}px 0, ${width}px 0, ${width - height * TAN}px 100%, 0 100%)`;

// what rows and panels are filled with, over the backdrop
export const PANEL = "rgba(8,4,12,.6)";

// a panel too tall for the skew, which would lean it over what it holds: its sides lean as a short one's
export const Panel = ({ style, children }: { style: Style; children: React.ReactNode }) => (
  <div
    style={{
      ...column,
      background: PANEL,
      clipPath: "polygon(16px 0, 100% 0, calc(100% - 16px) 100%, 0 100%)",
      ...style,
    }}
  >
    {children}
  </div>
);

// a text that long at most, ended on a whole word
export const cut = (text: string, most: number) =>
  text.length > most ? `${text.slice(0, most).replace(/[\s.,:;]+\S*$/, "")}…` : text;

export const counted = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;

// a player's name then their number, the name cut when both don't fit
export function Name({
  player,
  size,
  small,
  struck = false,
  style,
}: {
  player: PlayerName;
  size: number;
  small: number;
  struck?: boolean;
  style?: Style;
}) {
  const line: Style = struck ? { textDecoration: "line-through" } : {};
  return (
    <div style={{ ...baseline, ...style }}>
      <span style={{ ...ellipsis, ...line, fontSize: size }}>{player.name}</span>
      <span style={{ ...line, fontSize: small, color: FAINT }}>#{tagNumber(player.number)}</span>
    </div>
  );
}

// the skewed shape is its own layer so the content stays upright
export function Para({
  fill,
  edge,
  style,
  children,
}: {
  fill: string;
  edge?: string;
  style?: Style;
  children?: React.ReactNode;
}) {
  const layer: Style = {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    transform: SKEW,
  };
  return (
    <div
      style={{ position: "relative", display: "flex", alignItems: "center", zIndex: 0, ...style }}
    >
      <div style={{ ...layer, zIndex: -1, background: fill }} />
      {children}
      {/* drawn over the children so a cover never hides it */}
      {edge && <div style={{ ...layer, zIndex: 1, borderTop: `3px solid ${edge}` }} />}
    </div>
  );
}

const rgb = (colour: string) =>
  colour
    .slice(1)
    .match(/../g)!
    .map((hex) => Number.parseInt(hex, 16));

// fades to transparent black without premultiplied alpha, which darkens the edges as the cards always had
const fade = (colour: string) => {
  const [r, g, b] = rgb(colour);
  return Array.from({ length: 9 }, (_, k) => {
    const left = 1 - k / 8;
    return `rgba(${r! * left},${g! * left},${b! * left},${left}) ${9 * k}%`;
  }).join(", ");
};

// same colors and layout as the page's `.backdrop`
function fog(palette: string[]): Style {
  const base = rgb(palette[4]!).map((value) => Math.round(value * 0.72));
  // css paints the first gradient on top: the center, then edges, then corners
  const glows = [4, 1, 7, 3, 5, 0, 2, 6, 8].map((index) => {
    const [x, y, rx, ry] = FOG_LAYOUT[index]!;
    return `radial-gradient(${rx * 100}% ${ry * 100}% at ${x * 100}% ${y * 100}%, ${fade(palette[index]!)})`;
  });
  return { backgroundColor: `rgb(${base.join(",")})`, backgroundImage: glows.join(", ") };
}

const BOKEH = [
  [0.03, 0.2, 34],
  [0.55, 0.05, 16],
  [0.97, 0.52, 40],
  [0.62, 0.95, 22],
] as const;

// an image file's bytes, which takumi takes as they are: it would copy a data url many times in a render
export type Picture = Uint8Array;

export const Img = ({
  src,
  ...props
}: Omit<React.ComponentProps<"img">, "src" | "alt"> & { src: Picture }) => (
  <img {...props} src={src as unknown as string} alt="" />
);

const FOGS = "./data/fogs";
mkdirSync(FOGS, { recursive: true });

// kept on disk, one per palette and size
export const fogOf = cached(
  async (palette: string[], width: number, height: number) => {
    const file = Bun.file(`${FOGS}/${Bun.hash(JSON.stringify([palette, width, height]))}.png`);
    if (await file.exists()) return file.bytes();
    const png = await render(
      <div style={{ display: "flex", position: "relative", width, height, ...fog(palette) }}>
        {BOKEH.map(([x, y, r]) => (
          <div
            key={`${x}-${y}`}
            style={{
              position: "absolute",
              left: x * width - r,
              top: y * height - r,
              width: r * 2,
              height: r * 2,
              borderRadius: r,
              background: "rgba(255,255,255,.22)",
              boxShadow: "0 0 30px rgba(255,255,255,.35)",
            }}
          />
        ))}
      </div>,
      { width, height },
    );
    await Bun.write(file, png);
    return png;
  },
  { always: true, ttl: 0, max: 512 },
);

export const defaultFog = () => fogOf(DEFAULT_PALETTE, RW, RH);

// a picture blurred behind a card, or the fog without one
export const blurred = async (src: string | undefined, edit: "backdrop" | "behind") =>
  (src && (await picture(src, edit))) || defaultFog();

function Header({ date }: { date: Date }) {
  return (
    <div style={{ ...row, height: 96 }}>
      <Para
        fill="#000"
        // the slant hides the first 60px, so the brand is centered on what shows
        style={{
          width: 360,
          height: "100%",
          marginLeft: -60,
          paddingLeft: 60,
          justifyContent: "center",
        }}
      >
        <span style={{ fontSize: 44, fontWeight: 500 }}>Phigros</span>
        {/* the ++ tab of the Phigros++ icon (public/favicon.svg), raised to the cap height */}
        <svg
          width={54}
          height={36}
          viewBox="0 0 60 40"
          aria-hidden="true"
          style={{ marginLeft: 14, marginBottom: 12 }}
        >
          <path d="M12 0h48L48 40H0z" fill="#f4f2f6" />
          <path
            d="M15 17.5h16v5H15zM20.5 12h5v16h-5zM34 17.5h16v5H34zM39.5 12h5v16h-5z"
            fill="#0d0a0e"
          />
        </svg>
      </Para>
      <Para fill="#fff" style={{ width: 11, height: "100%", marginLeft: 10 }} />
      <div
        style={{
          ...column,
          alignItems: "flex-end",
          gap: 4,
          marginLeft: "auto",
          marginRight: 64,
        }}
      >
        <span style={{ fontSize: 26, color: DIM }}>
          {date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
        </span>
        {/* chat apps keep a preview for long, this tells how old the one shown is */}
        <span style={{ fontSize: 16, color: FAINT }}>
          {WORDS.card.updated}{" "}
          {new Date().toLocaleString("en-US", {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
            timeZone: "UTC",
          })}{" "}
          UTC
        </span>
      </div>
    </div>
  );
}

// the height a backdrop is drawn at for a card of that width
export const backdropHeight = (width: number) => (width === 900 ? 1600 : width === 1600 ? 900 : RH);

export function Frame({
  date,
  backdrop,
  width = RW,
  height = RH,
  children,
}: {
  date: Date;
  backdrop?: Picture;
  width?: number;
  height?: number;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        position: "relative",
        ...column,
        width,
        height,
        ...TEXT,
        background: "#14121a",
        overflow: "hidden",
        zIndex: 0,
      }}
    >
      {backdrop &&
        // a tall card repeats the backdrop at its own size, every other copy mirrored so they join
        Array.from({ length: Math.ceil(height / backdropHeight(width)) }, (_, i) => (
          <Img
            // biome-ignore lint/suspicious/noArrayIndexKey: the copies never move
            key={i}
            src={backdrop}
            width={width}
            height={backdropHeight(width)}
            style={{
              position: "absolute",
              top: i * backdropHeight(width),
              zIndex: -1,
              ...(i % 2 && { transform: "scaleY(-1)" }),
            }}
          />
        ))}
      <Header date={date} />
      {children}
      <span style={{ position: "absolute", left: 64, bottom: 30, fontSize: 18, color: FAINT }}>
        {WORDS.card.footer}
      </span>
      <span style={{ position: "absolute", right: 64, bottom: 30, fontSize: 18, color: DIM }}>
        {SITE}
      </span>
    </div>
  );
}

// one of the site's images, whose room stays empty when it isn't there
export async function Slanted({
  src,
  edit = "tile",
  width,
  height,
  style,
}: {
  src?: string;
  edit?: Edit;
  width: number;
  height: number;
  style?: Style;
}) {
  const image = src && (await picture(src, edit));
  if (!image) return <div style={{ width, flexShrink: 0, ...style }} />;
  return (
    <Img
      src={image}
      width={width}
      height={height}
      style={{ objectFit: "cover", clipPath: slanted(width, height), ...style }}
    />
  );
}

export async function Ribbon({
  player,
  width = 740,
  size = 56,
  struck = false,
}: {
  player: PlayerName;
  width?: number;
  size?: number;
  struck?: boolean;
}) {
  const avatar = await picture(avatarUrl(player.avatar), "avatar");
  const slant = (RIBBON * TAN) / 2; // how far the top and bottom edges sit off the center line
  return (
    <Para fill="#000" style={{ width, height: RIBBON }}>
      {avatar && (
        <Img
          src={avatar}
          width={132 + 2 * slant}
          height={RIBBON}
          style={{
            objectFit: "cover",
            clipPath: slanted(132 + 2 * slant, RIBBON),
            marginLeft: -slant,
          }}
        />
      )}
      <Name
        player={player}
        size={size}
        small={30}
        struck={struck}
        style={{ maxWidth: width - (avatar ? 220 : 140), marginLeft: avatar ? 19 : 64 }}
      />
    </Para>
  );
}

export function Stat({
  label,
  value,
  total,
  small,
}: {
  label: string;
  value: number;
  total?: number;
  small?: boolean;
}) {
  return (
    <div style={{ ...column, alignItems: "center", flex: 1 }}>
      <div style={baseline}>
        <span style={{ fontSize: small ? 34 : 60 }}>{value}</span>
        {total !== undefined && <span style={{ fontSize: 26 }}>/{total}</span>}
      </div>
      <span style={{ fontSize: small ? 18 : 22, ...(small && { color: DIM }) }}>{label}</span>
    </div>
  );
}

export function RankGlyph({ score, fc, style }: { score: number; fc: boolean; style?: Style }) {
  const rank = rankOf(score, fc);
  const [color, glow] =
    rank === "φ"
      ? ["#f5f25b", "rgba(245,242,91,.9)"]
      : fc
        ? ["#4f8df5", "rgba(79,141,245,.8)"]
        : ["#fff", undefined];
  return (
    <span
      style={{ ...style, color, fontWeight: 600, ...(glow && { textShadow: `0 0 11px ${glow}` }) }}
    >
      {rank}
    </span>
  );
}

export function Icon({ d, size, colour }: { d: string; size: number; colour: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={colour}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

// the RKS beside a white label, as the player card's
export function Rks({
  value,
  label,
  height = 120,
}: {
  value: number;
  label: string;
  height?: number;
}) {
  return (
    <Para fill="rgba(8,4,12,.55)" style={{ height, paddingRight: 40 }}>
      <Para
        fill="#fff"
        style={{ height: "100%", paddingLeft: 30, paddingRight: 30, justifyContent: "center" }}
      >
        <span style={{ color: "#000", fontSize: height * 0.3, fontWeight: 500 }}>{label}</span>
      </Para>
      <span style={{ marginLeft: 28, fontSize: height * 0.75, fontWeight: 300 }}>
        {value.toFixed(2)}
      </span>
    </Para>
  );
}

export function Level({
  level,
  constant,
  width = constant === undefined ? 64 : 88,
}: {
  level: string;
  constant?: number;
  width?: number;
}) {
  return (
    <Para
      fill={LEVEL_COLORS[level] ?? "#888"}
      style={{ width, height: 28, justifyContent: "center", flexShrink: 0 }}
    >
      <span style={{ fontSize: 16, fontWeight: 600 }}>
        {level}
        {constant !== undefined && ` ${constant.toFixed(1)}`}
      </span>
    </Para>
  );
}

// the game's Challenge Mode badge: the level on its tier's color, as the site's .challenge-badge
const TIERS: Record<string, [fill: string, ink: string]> = {
  White: ["#fff", "#000"],
  Green: [LEVEL_COLORS.EZ!, "#fff"],
  Blue: [LEVEL_COLORS.HD!, "#fff"],
  Red: [LEVEL_COLORS.IN!, "#fff"],
  Gold: ["#f2c65a", "#000"],
  Rainbow: ["linear-gradient(100deg, #ff9a9a, #ffd36e, #8cf29a, #8fdcff, #c79bff)", "#000"],
};

export function Challenge({ value, height }: { value: number | null; height: number }) {
  const challenge = value === null ? undefined : challengeRank(value);
  if (!challenge) return null;
  const [fill, ink] = TIERS[challenge.colour]!;
  return (
    <Para
      fill={fill}
      style={{
        height,
        minWidth: height * 1.3,
        paddingLeft: 18,
        paddingRight: 18,
        justifyContent: "center",
      }}
    >
      <span style={{ fontSize: height * 0.66, lineHeight: 1, color: ink }}>{challenge.level}</span>
    </Para>
  );
}

export const coverOf = (song: string) =>
  `/covers/${encodeURIComponent(canonicalSongId(song))}.avif`;

// a line through the values, as an svg path in a box of that size. a flat line sits in the middle
export function linePath(values: number[], width: number, height: number) {
  if (!values.length) return "";
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = Math.max(0.1, high - low);
  const middle = (low + high) / 2;
  return values
    .map((value, i) => {
      const x = values.length > 1 ? (i / (values.length - 1)) * width : width / 2;
      const y = height / 2 - ((value - middle) / span) * height * 0.9;
      return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

export function Line({
  values,
  width,
  height,
  colour,
}: {
  values: number[];
  width: number;
  height: number;
  colour: string;
}) {
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path
        d={linePath(values, width, height)}
        fill="none"
        stroke={colour}
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Chip({ children }: { children: React.ReactNode }) {
  return (
    <Para fill={PANEL} style={{ height: 44, paddingLeft: 24, paddingRight: 24 }}>
      <span style={{ fontSize: 24 }}>{children}</span>
    </Para>
  );
}

export const COVER_W = 440;
export const COVER_H = Math.round((COVER_W * 540) / 1024);
export const POSTER_W = 480;
export const POSTER_H = 270;
export const THUMB_W = 256;
export const THUMB_H = 144;

// how the cards cut each picture
const EDITS = {
  avatar: (image: Sharp) => image,
  podium: (image: Sharp) => image.resize(152, 152),
  backdrop: (image: Sharp) => image.resize(RW, RH).blur(24).modulate({ brightness: 0.45 }),
  cover: (image: Sharp) => image.resize(COVER_W * 2),
  beside: (image: Sharp) => image.resize(POSTER_W * 2, POSTER_H * 2, { fit: "cover" }),
  behind: (image: Sharp) =>
    image.resize(RW, RH, { fit: "cover" }).blur(28).modulate({ brightness: 0.4 }),
  thumb: (image: Sharp) => image.resize(THUMB_W * 2, THUMB_H * 2, { fit: "cover" }),
  tile: (image: Sharp) => image.resize(384, 216, { fit: "cover" }),
};
export type Edit = keyof typeof EDITS;

export const picture = cached(
  async (url: string, edit: Edit): Promise<Picture | undefined> => {
    const file = siteFile(url);
    if (!file) return undefined;
    return EDITS[edit](sharp(file)).png().toBuffer();
  },
  // every song's tile fits, a missing file counts as a byte
  { always: true, ttl: 0, max: 2048, bytes: 128 << 20, size: (image) => image?.length ?? 1 },
);

const FONT_FILES = [
  ["Saira", 300, "Saira-300.ttf"],
  ["Saira", 400, "Saira-400.ttf"],
  ["Saira", 500, "Saira-500.ttf"],
  ["Saira", 600, "Saira-600.ttf"],
  [MONO, 400, "JetBrainsMono.ttf"],
  ["Phi", 600, "DejaVuSans-Bold-phi.ttf"], // just φ, curly like the site's
  // what Saira lacks, each character in one of them (scripts/build-card-fonts.ts)
  ["DejaVu Sans", 400, "DejaVuSans.ttf"],
  ["Noto Sans SC", 400, "NotoSansSC.ttf"],
  ["Noto Sans KR", 400, "NotoSansKR.ttf"],
  ["Noto Sans Armenian", 400, "NotoSansArmenian.ttf"],
] as const;

// made again with each game, whose data holds the fallback fonts
const renderer = cached(
  async () => {
    const renderer = new Renderer();
    for (const [name, weight, file] of FONT_FILES)
      await renderer.registerFont({
        name,
        weight,
        data: readFileSync(siteFile(`/fonts/card/${file}`)!),
      });
    return renderer;
  },
  { always: true, ttl: 0 },
);

// what drew the cards before art, and still does when it can't
async function takumi(card: React.ReactElement, size: Size) {
  const { node, css } = await fromJsx(card);
  const raw = await (await renderer()).render(node, { ...size, format: "raw", css });
  return sharp(raw, { raw: { ...size, channels: 4 } })
    .png()
    .toBuffer();
}

/** the card as a PNG */
export const render = async (card: React.ReactElement, size: Size = CARDS.replay) =>
  (await askArt(card, size)) ?? takumi(card, size);

// the finished cards, in a Dragonfly of their own which drops the least asked ones when it's full: another release or
// game draws them again. a command fails at once while it's away instead of waiting for it
const url = process.env.CARDS_URL;
const kept = url
  ? new RedisClient(url, { enableOfflineQueue: false, connectionTimeout: 1000, maxRetries: 1e9 })
  : undefined;
const missed = (error: unknown) => {
  log.error("cards.failed", { error });
  return null;
};
const connected = kept?.connect().catch(missed);
const drawing = new Map<string, Promise<Buffer>>();

// a card is drawn once for what it shows. one given the day it's drawn is drawn again the next day
export const drawn =
  <A extends unknown[]>(name: string, draw: (...args: A) => Promise<Buffer>) =>
  (...args: A) => {
    const shown = new Bun.CryptoHasher("sha256").update(JSON.stringify(args)).digest("base64url");
    const key = `card:${build}:${game().version}:${name}:${shown}`;
    const load = async () => {
      await connected;
      const found = await kept?.getBuffer(key).catch(missed);
      if (found) return Buffer.from(found.buffer, found.byteOffset, found.length);
      const card = await draw(...args);
      void kept?.set(key, card, "EX", DAY / 1000).catch(missed);
      return card;
    };
    // asked twice at once, it's drawn once
    const card = drawing.get(key) ?? load().finally(() => drawing.delete(key));
    drawing.set(key, card);
    return card;
  };

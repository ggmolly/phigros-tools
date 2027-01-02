"use no memo";

import { luaParts } from "../../src/components/code";
import { today } from "../cache";
import { render } from "./art";
import {
  blurred,
  Chip,
  column,
  DIM,
  drawn,
  ellipsis,
  FAINT,
  Frame,
  MONO,
  PANEL,
  Panel,
  Para,
  row,
  Slanted,
  slanted,
  TAN,
} from "./draw";

export interface Item {
  // a picture's url
  cover?: string;
  avatar?: string;
  badge?: [text: string, fill: string, ink?: string];
  title: string;
  note?: string;
  value?: string;
}

export interface Side {
  name: string;
  value?: string;
  won: boolean;
}
// a round and its matches from the top, each one's winner going to the match of the next at half its place
export interface Round {
  name: string;
  matches: { sides: Side[]; live: boolean; champion: boolean }[];
}

// what a page is about, then the one thing of it its card shows
export interface PageShown {
  title: string;
  text: string;
  chips?: string[];
  rows?: Item[];
  code?: string;
  poster?: string;
  covers?: string[];
  bracket?: Round[];
}

const LEFT = 430;
const RIGHT = 622;
const STEP = 60; // from a row to the next

const WIDE = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uff00-\uff60]/g;
// the biggest size a title fits in three lines at, its longest word on one
function titleSize(title: string) {
  const long = title.length + (title.match(WIDE)?.length ?? 0);
  const word = Math.max(
    ...title
      .replace(WIDE, " ")
      .split(/\s/)
      .map((word) => word.length),
  );
  return Math.floor(Math.min(76, Math.max(46, 1300 / long), LEFT / (word * 0.56)));
}

const Rows = ({ rows }: { rows: Item[] }) => (
  <div style={{ ...column, gap: STEP - 56 }}>
    {rows.map(({ cover, avatar, badge, title, note, value }, i) => (
      <Para
        // biome-ignore lint/suspicious/noArrayIndexKey: rows are drawn once in this order
        key={i}
        fill={PANEL}
        // each starts where the slant of the one above leaves it
        style={{
          height: 56,
          width: RIGHT - (rows.length - 1) * STEP * TAN,
          marginLeft: (rows.length - 1 - i) * STEP * TAN,
          paddingLeft: cover || avatar ? 0 : 26,
          paddingRight: 26,
          gap: 16,
        }}
      >
        {(cover || avatar) && (
          <Slanted
            src={cover ?? avatar}
            edit={cover ? "tile" : "avatar"}
            width={100}
            height={56}
            style={{ marginLeft: -7 }}
          />
        )}
        {badge && (
          <Para
            fill={badge[1]}
            style={{ minWidth: 88, height: 30, padding: "0 14px", justifyContent: "center" }}
          >
            <span style={{ fontSize: 17, fontWeight: 600, color: badge[2] ?? "#fff" }}>
              {badge[0]}
            </span>
          </Para>
        )}
        <div style={{ ...column, flex: 1, minWidth: 0 }}>
          <span style={{ ...ellipsis, fontSize: 22, lineHeight: 1.25 }}>{title}</span>
          {note && (
            <span style={{ ...ellipsis, fontSize: 15, lineHeight: 1.25, color: DIM }}>{note}</span>
          )}
        </div>
        {value && <span style={{ fontSize: 24, fontWeight: 500 }}>{value}</span>}
      </Para>
    ))}
  </div>
);

const LINES = 15;
const CHARS = 58;
const INKS = {
  comment: FAINT,
  string: "#f5f25b",
  keyword: "#8fdcff",
  number: "#ffc46b",
  call: "#c9b8ff",
};

// a line's colored parts, ended at the card's width. spaces at the ends of a part would be dropped
function partsOf(line: string) {
  let at = 0;
  return luaParts(line).map(({ kind, text }) => {
    const left = CHARS - at;
    at += text.length;
    const shown = text.length > left ? `${text.slice(0, Math.max(0, left - 1))}…` : text;
    return {
      ink: kind ? INKS[kind] : "#fff",
      text: left > 0 ? shown.replaceAll(" ", "\u00a0") : "",
    };
  });
}

function Code({ code }: { code: string }) {
  // comments lined up on the right are brought back near what they're about
  const lines = code
    .trimEnd()
    .replace(/ {3,}--/g, "  --")
    .split("\n")
    .slice(0, LINES);
  return (
    <Panel style={{ width: RIGHT + 20, padding: "24px 42px" }}>
      {lines.map((line, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: lines are drawn once in this order
          key={i}
          style={{ display: "flex", height: 25, fontFamily: MONO, fontSize: 16, lineHeight: 1.5 }}
        >
          {partsOf(line).map(({ ink, text }, j) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: as its line
            <span key={j} style={{ flexShrink: 0, color: ink }}>
              {text}
            </span>
          ))}
        </div>
      ))}
    </Panel>
  );
}

const COVER = { width: 284, height: 148 };
const COVER_STEP = COVER.height + 10;

const Covers = ({ covers }: { covers: string[] }) => (
  <div style={{ position: "relative", display: "flex", width: RIGHT, height: 3 * COVER_STEP }}>
    {covers.slice(0, 6).map((src, i) => {
      const [x, y] = [i % 2, Math.floor(i / 2)];
      return (
        <Slanted
          key={src}
          src={src}
          {...COVER}
          style={{
            position: "absolute",
            top: y * COVER_STEP,
            left: (2 - y) * COVER_STEP * TAN + x * (COVER.width - COVER.height * TAN + 10),
          }}
        />
      );
    })}
  </div>
);

const TREE = { width: 650, height: 430, gap: 36, match: 300 };
const GOLD = "#f5f25b";

function Bracket({ rounds }: { rounds: Round[] }) {
  const gaps = (rounds.length - 1) * TREE.gap;
  const width = Math.min(TREE.match, (TREE.width - gaps) / rounds.length);
  const whole = width * rounds.length + gaps;
  const line = Math.min(36, Math.floor((TREE.height / rounds[0]!.matches.length - 4) / 2));
  const size = Math.round(9 + line * 0.27);
  // how far in the slant puts the middle of a match's sides
  const inset = (line * 2 * TAN) / 2;
  const left = (round: number) => round * (width + TREE.gap);
  const middle = (round: number, place: number) =>
    ((place + 0.5) * TREE.height) / rounds[round]!.matches.length;
  const links = rounds
    .slice(0, -1)
    .flatMap(({ matches }, round) =>
      matches.map(({ champion }, place) => ({
        champion,
        d: `M${left(round) + width - inset} ${middle(round, place)}H${left(round + 1) - TREE.gap / 2}V${middle(round + 1, Math.floor(place / 2))}H${left(round + 1) + inset}`,
      })),
    )
    // the champion's way is drawn over the others
    .sort((a, b) => Number(a.champion) - Number(b.champion));
  return (
    <div style={{ ...column, width: whole, gap: 6 }}>
      <div style={{ display: "flex", gap: TREE.gap }}>
        {rounds.map(({ name }) => (
          <span key={name} style={{ ...ellipsis, width, fontSize: 16, color: DIM }}>
            {name}
          </span>
        ))}
      </div>
      <div style={{ position: "relative", display: "flex", height: TREE.height }}>
        <svg
          width={whole}
          height={TREE.height}
          viewBox={`0 0 ${whole} ${TREE.height}`}
          fill="none"
          strokeWidth="2"
          aria-hidden="true"
          style={{ position: "absolute", top: 0, left: 0 }}
        >
          {links.map(({ d, champion }) => (
            <path key={d} d={d} stroke={champion ? GOLD : "rgba(255,255,255,.35)"} />
          ))}
        </svg>
        {rounds.flatMap(({ name, matches }, round) =>
          matches.map(({ sides, live }, place) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: matches are drawn once in this order
              key={`${name} ${place}`}
              style={{
                ...column,
                position: "absolute",
                left: left(round),
                top: middle(round, place) - line,
                width,
                height: line * 2,
                background: live ? "rgba(36,70,88,.95)" : "rgba(8,4,12,.72)",
                clipPath: slanted(width, line * 2),
              }}
            >
              {sides.map(({ name, value, won }, side) => {
                const final = won && round === rounds.length - 1;
                const ink = won || sides.every((each) => !each.won) ? "#fff" : FAINT;
                return (
                  <div
                    // biome-ignore lint/suspicious/noArrayIndexKey: a match's sides never move
                    key={side}
                    style={{
                      ...row,
                      height: line,
                      gap: 8,
                      paddingLeft: 12 + (1 - side) * line * TAN,
                      paddingRight: 10 + side * line * TAN,
                      fontSize: size,
                      color: final ? "#000" : ink,
                      ...(won && { background: final ? "#8fdcff" : "rgba(255,255,255,.16)" }),
                    }}
                  >
                    <span style={{ ...ellipsis, flex: 1, minWidth: 0 }}>{name}</span>
                    {value && <span style={{ fontSize: size - 2 }}>{value}</span>}
                  </div>
                );
              })}
            </div>
          )),
        )}
      </div>
    </div>
  );
}

function PageCard({ title, text, chips = [], rows, code, poster, covers, bracket }: PageShown) {
  return (
    <div
      style={{
        ...row,
        height: 474,
        paddingLeft: 64,
        paddingRight: code ? 28 : 48,
        justifyContent: "space-between",
      }}
    >
      <div style={{ ...column, width: LEFT }}>
        <span
          style={{
            display: "block",
            lineClamp: 3,
            fontSize: titleSize(title),
            fontWeight: 300,
            lineHeight: 1.1,
          }}
        >
          {title}
        </span>
        <span
          style={{
            display: "block",
            lineClamp: 5,
            marginTop: 20,
            fontSize: 24,
            lineHeight: 1.4,
            color: DIM,
          }}
        >
          {text}
        </span>
        {chips.length > 0 && (
          <div style={{ ...row, flexWrap: "wrap", gap: 12, marginTop: 26, marginLeft: 6 }}>
            {chips.map((chip) => (
              <Chip key={chip}>{chip}</Chip>
            ))}
          </div>
        )}
      </div>
      {rows && <Rows rows={rows} />}
      {code && <Code code={code} />}
      {poster && <Slanted src={poster} edit="beside" width={600} height={338} />}
      {covers && <Covers covers={covers} />}
      {bracket && <Bracket rounds={bracket} />}
    </div>
  );
}

const pageCard = drawn("pageCard", async (shown: PageShown, _day: string) =>
  render(
    <Frame
      date={new Date()}
      backdrop={
        await blurred(shown.poster ?? shown.covers?.[0] ?? shown.rows?.[0]?.cover, "behind")
      }
    >
      <PageCard {...shown} />
    </Frame>,
  ),
);

export const renderPageCard = (shown: PageShown) => pageCard(shown, today());

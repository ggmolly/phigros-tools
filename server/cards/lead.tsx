"use no memo";

import { en } from "../../src/i18n/messages/en";
import type { Mod } from "../../src/mods";
import { releaseTag } from "../../src/release";
import type { Release } from "../../src/releases";
import { type Idea, stageInk } from "../../src/roadmap";
import { today } from "../cache";
import { render } from "./art";
import {
  blurred,
  Chip,
  column,
  counted,
  cut,
  DIM,
  defaultFog,
  drawn,
  ellipsis,
  Frame,
  Icon,
  PANEL,
  Para,
  type Picture,
  POSTER_H,
  POSTER_W,
  RH,
  row,
  Slanted,
  TAN,
  THUMB_H,
  THUMB_W,
} from "./draw";

// lucide icons, as the game's Mods tab draws them
const VERIFIED =
  "M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Zm12.15.38-5.5 5.5L8 12";

const bytes = (size: number) =>
  size < 1e6 ? `${(size / 1e3).toFixed(1)} kB` : `${(size / 1e6).toFixed(1)} MB`;

async function Lead({
  title,
  wraps,
  about,
  text,
  chips = [],
  date,
  poster,
}: {
  title: string;
  wraps?: boolean;
  about: React.ReactNode;
  text: string;
  chips?: string[];
  date: Date;
  poster?: string;
}) {
  return (
    <Frame date={date} backdrop={await blurred(poster, "behind")}>
      <div style={{ display: "flex", marginTop: 48, paddingLeft: 64, paddingRight: 48, gap: 36 }}>
        <div style={{ ...column, flex: 1, minWidth: 0 }}>
          <span
            style={{
              ...(wraps
                ? { display: "block", lineClamp: 2, fontSize: 48 }
                : { ...ellipsis, fontSize: 68 }),
              fontWeight: 500,
              lineHeight: 1.15,
            }}
          >
            {title}
          </span>
          <div style={{ ...row, gap: 10, marginTop: 10, fontSize: 28, color: DIM }}>{about}</div>
          <span
            style={{ marginTop: 26, fontSize: 25, lineHeight: 1.4, color: "rgba(255,255,255,.88)" }}
          >
            {cut(text, 150)}
          </span>
          <div style={{ ...row, gap: 18, marginTop: 30, marginLeft: 6 }}>
            {chips.map((chip) => (
              <Chip key={chip}>{chip}</Chip>
            ))}
          </div>
        </div>
        {poster && (
          <div style={{ display: "flex", marginTop: 12 }}>
            <Slanted src={poster} edit="beside" width={POSTER_W} height={POSTER_H} />
          </div>
        )}
      </div>
    </Frame>
  );
}

const SHOWN = 3; // mods on the catalog's card
const THUMB_STEP = THUMB_H + 18;

const posterOf = (mod: Mod) => mod.poster && `/catalog/${mod.poster}`;

function ModsCard({ mods, backdrop }: { mods: Mod[]; backdrop: Picture }) {
  const shown = mods.slice(0, SHOWN);
  return (
    <Frame date={new Date()} backdrop={backdrop}>
      <div style={{ display: "flex", flex: 1, paddingLeft: 64, paddingRight: 48 }}>
        <div style={{ ...column, width: 470, marginTop: 70 }}>
          <span style={{ fontSize: 112, fontWeight: 300, lineHeight: 1 }}>Mods</span>
          <span style={{ marginTop: 22, fontSize: 28, lineHeight: 1.35, color: DIM }}>
            Made by players for Phigros++, installed from the game's settings.
          </span>
          <div style={{ ...row, marginTop: 30, marginLeft: 6 }}>
            <Chip>{counted(mods.length, "mod")}</Chip>
          </div>
        </div>
        <div
          style={{
            position: "relative",
            display: "flex",
            flex: 1,
            marginTop: (RH - 96 - 60 - shown.length * THUMB_STEP) / 2,
          }}
        >
          {shown.map((mod, index) => (
            <div
              key={mod.repo}
              style={{
                ...row,
                position: "absolute",
                top: index * THUMB_STEP,
                left: 150 - index * THUMB_STEP * TAN,
                gap: 22,
              }}
            >
              {mod.poster ? (
                <Slanted src={posterOf(mod)} edit="thumb" width={THUMB_W} height={THUMB_H} />
              ) : (
                <Para
                  fill={PANEL}
                  style={{ width: THUMB_W - THUMB_H * TAN, height: THUMB_H, flexShrink: 0 }}
                />
              )}
              <div style={{ ...column, width: 250 }}>
                <span style={{ ...ellipsis, fontSize: 32, fontWeight: 500 }}>{mod.name}</span>
                <div style={{ ...row, gap: 8, marginTop: 4 }}>
                  <Icon d={VERIFIED} size={22} colour="#8fdcff" />
                  <span style={{ ...ellipsis, fontSize: 22, color: DIM }}>{mod.author}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}

export const renderModCard = drawn("renderModCard", (mod: Mod) =>
  render(
    <Lead
      title={mod.name}
      about={[
        <Icon key="badge" d={VERIFIED} size={30} colour="#8fdcff" />,
        <span key="author">{mod.author}</span>,
      ]}
      text={mod.description}
      chips={[mod.version, bytes(mod.size)]}
      date={new Date(mod.updated)}
      poster={posterOf(mod)}
    />,
  ),
);

export const renderReleaseCard = drawn("renderReleaseCard", (release: Release) =>
  render(
    <Lead
      title={release.title}
      wraps
      about={releaseTag(release)}
      text={release.summary}
      date={new Date(release.date)}
      poster={release.shown && `/releases/${release.shown.poster}`}
    />,
  ),
);

export const renderModsCard = (mods: Mod[]) => modsCard(mods, today());

const modsCard = drawn("modsCard", async (mods: Mod[], _day: string) =>
  render(<ModsCard mods={mods} backdrop={await defaultFog()} />),
);

// an idea of the roadmap: its title, who posted it, what it says, then where it stands on slabs like the page's
function IdeaCard({ idea, backdrop }: { idea: Idea; backdrop: Picture }) {
  const [fill, ink] = stageInk(idea.kind, idea.stage);
  const said = en.roadmap;
  return (
    <Frame date={new Date(idea.path[0]![1])} backdrop={backdrop}>
      <div style={{ ...column, marginTop: 40, paddingLeft: 64 }}>
        <span
          style={{
            display: "block",
            lineClamp: 2,
            width: 1040,
            fontSize: idea.title.length > 34 ? 56 : 76,
            fontWeight: 300,
            lineHeight: 1.1,
          }}
        >
          {idea.title}
        </span>
        <span
          style={{
            display: "block",
            lineClamp: 2,
            width: 900,
            marginTop: 20,
            fontSize: 26,
            lineHeight: 1.35,
            color: DIM,
          }}
        >
          {idea.body.replace(/\s+/g, " ")}
        </span>
      </div>
      <div style={{ ...row, gap: 12, position: "absolute", left: 70, bottom: 84 }}>
        <Para fill={fill} style={{ height: 60, paddingLeft: 30, paddingRight: 30 }}>
          <span style={{ fontSize: 30, fontWeight: 500, color: ink }}>
            {said.stages[idea.stage]}
          </span>
        </Para>
        {[
          said.kind[idea.kind],
          ...(idea.kind === "suggestions" ? [said.upvotes(idea.votes)] : []),
        ].map((fact) => (
          <Para
            key={fact}
            fill="rgba(6,3,8,.78)"
            style={{ height: 60, paddingLeft: 30, paddingRight: 30 }}
          >
            <span style={{ fontSize: 30 }}>{fact}</span>
          </Para>
        ))}
      </div>
    </Frame>
  );
}

export const renderIdeaCard = drawn("renderIdeaCard", async (idea: Idea) =>
  render(<IdeaCard idea={idea} backdrop={await defaultFog()} />),
);

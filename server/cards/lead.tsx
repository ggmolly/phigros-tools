"use no memo";

import { en } from "../../src/i18n/messages/en";
import type { Mod } from "../../src/mods";
import { releaseTag } from "../../src/release";
import type { Release } from "../../src/releases";
import { type Idea, stageInk } from "../../src/roadmap";
import { DISCORD_MARK } from "../../src/site";
import { cached, today } from "../cache";
import {
  Chip,
  counted,
  DIM,
  defaultFog,
  drawn,
  type Edit,
  ellipsis,
  Frame,
  Icon,
  Para,
  POSTER_H,
  POSTER_W,
  picture,
  RH,
  render,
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

function Lead({
  title,
  wraps,
  about,
  text,
  chips = [],
  date,
  poster,
  backdrop,
}: {
  title: string;
  wraps?: boolean;
  about: React.ReactNode;
  text: string;
  chips?: string[];
  date: Date;
  poster?: string;
  backdrop: string;
}) {
  // three lines of it at most, ending on a whole word
  const cut = text.length > 150 ? `${text.slice(0, 150).replace(/\s+\S*$/, "")}…` : text;
  return (
    <Frame date={date} backdrop={backdrop}>
      <div style={{ display: "flex", marginTop: 48, paddingLeft: 64, paddingRight: 48, gap: 36 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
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
            {cut}
          </span>
          <div style={{ ...row, gap: 18, marginTop: 30, marginLeft: 6 }}>
            {chips.map((chip) => (
              <Chip key={chip}>{chip}</Chip>
            ))}
          </div>
        </div>
        {poster && (
          <div style={{ display: "flex", marginTop: 12 }}>
            <Slanted src={poster} width={POSTER_W} height={POSTER_H} />
          </div>
        )}
      </div>
    </Frame>
  );
}

const SHOWN = 3; // mods on the catalog's card
const THUMB_STEP = THUMB_H + 18;

function ModsCard({
  mods,
  posters,
  backdrop,
}: {
  mods: Mod[];
  posters: (string | undefined)[];
  backdrop: string;
}) {
  const shown = mods.slice(0, SHOWN);
  return (
    <Frame date={new Date()} backdrop={backdrop}>
      <div style={{ display: "flex", flex: 1, paddingLeft: 64, paddingRight: 48 }}>
        <div style={{ display: "flex", flexDirection: "column", width: 470, marginTop: 70 }}>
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
              {posters[index] ? (
                <Slanted src={posters[index]} width={THUMB_W} height={THUMB_H} />
              ) : (
                <Para
                  fill="rgba(8,4,12,.6)"
                  style={{ width: THUMB_W - THUMB_H * TAN, height: THUMB_H }}
                />
              )}
              <div style={{ display: "flex", flexDirection: "column", width: 250 }}>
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

const posterOf = (mod: Mod, edit: Edit) =>
  mod.poster ? picture(`/catalog/${mod.poster}`, edit) : undefined;

const imagesOf = async (of: (edit: Edit) => Promise<string | undefined> | undefined) => {
  const [poster, behind] = await Promise.all([of("beside"), of("behind")]);
  return { poster, backdrop: behind ?? (await defaultFog()) };
};

export const renderModCard = cached(async (mod: Mod) => {
  const images = await imagesOf((edit) => posterOf(mod, edit));
  return render(
    <Lead
      title={mod.name}
      about={[
        <Icon key="badge" d={VERIFIED} size={30} colour="#8fdcff" />,
        <span key="author">{mod.author}</span>,
      ]}
      text={mod.description}
      chips={[mod.version, bytes(mod.size)]}
      date={new Date(mod.updated)}
      {...images}
    />,
  );
}, drawn);

export const renderReleaseCard = cached(async (release: Release) => {
  const images = await imagesOf((edit) =>
    release.shown ? picture(`/releases/${release.shown.poster}`, edit) : undefined,
  );
  return render(
    <Lead
      title={release.title}
      wraps
      about={releaseTag(release)}
      text={release.summary}
      date={new Date(release.date)}
      {...images}
    />,
  );
}, drawn);

export const renderModsCard = (mods: Mod[]) => modsCard(mods, today());

const modsCard = cached(async (mods: Mod[], _day: string) => {
  const [backdrop, ...posters] = await Promise.all([
    defaultFog(),
    ...mods.slice(0, SHOWN).map((mod) => posterOf(mod, "thumb")),
  ]);
  return render(<ModsCard mods={mods} posters={posters} backdrop={backdrop!} />);
}, drawn);

// an idea of the roadmap: its title, who posted it, what it says, then where it stands on slabs like the page's
function IdeaCard({ idea, backdrop }: { idea: Idea; backdrop: string }) {
  const [fill, ink] = stageInk(idea.kind, idea.stage);
  const said = en.roadmap;
  return (
    <Frame date={new Date(idea.path[0]![1])} backdrop={backdrop}>
      <div style={{ display: "flex", flexDirection: "column", marginTop: 40, paddingLeft: 64 }}>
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
        <div style={{ ...row, gap: 12, marginTop: 16, fontSize: 30, color: DIM }}>
          {idea.by.discord && (
            <svg width={32} height={32} viewBox="0 0 24 24" fill={DIM} aria-hidden="true">
              <path d={DISCORD_MARK} />
            </svg>
          )}
          <span>{idea.by.name}</span>
        </div>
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
          said.replies(idea.replies.length),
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

export const renderIdeaCard = cached(
  async (idea: Idea) => render(<IdeaCard idea={idea} backdrop={await defaultFog()} />),
  drawn,
);

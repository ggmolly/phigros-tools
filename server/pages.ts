import {
  type CatalogSong,
  CUSTOM_LEVELS,
  type CustomSong,
  catalogSong,
  catalogSongs,
  catalogTotal,
  chapterOfSlug,
  customSongs,
  songCover,
} from "../src/catalog";
import { avatarUrl } from "../src/components/primitives";
import { FAN_SITES, fanWorth } from "../src/fancharts";
import type { Locale } from "../src/i18n/locales";
import { type Messages, messagesOf } from "../src/i18n/messages";
import { chartRks } from "../src/metrics";
import { LEVEL_COLORS } from "../src/modules";
import { tagOf } from "../src/plays";
import { releaseTag } from "../src/release";
import { type Kind, OPEN, stageInk } from "../src/roadmap";
import { type RoomSummary, roomSize } from "../src/rooms";
import { DOCS_ABOUT, DOCS_NAME } from "../src/seo";
import { championOf, roundOf, type TournamentView } from "../src/tournaments";
import type { Item, PageShown, Round } from "./cards/pages";
import { docs, pages } from "./docs";
import { fanCharts } from "./fancharts";
import { playedRooms } from "./matches";
import { notes } from "./releases";
import { playerRanking } from "./replays";
import { ideasOf } from "./roadmap";
import { openRooms } from "./rooms";
import { tournamentView } from "./tournaments";

// what the link preview of each page shows (cards/pages.tsx): its own words, and what it holds at that time
const ROWS = 7;

const levelBadge = (level: string, constant: string): Item["badge"] => [
  `${level} ${constant}`,
  LEVEL_COLORS[level] ?? "#888",
];

// the charts of songs, the hardest first
const hardest = (songs: (CatalogSong | CustomSong)[]) =>
  songs
    .flatMap((song) =>
      song.constants.flatMap((constant, index) =>
        constant == null ? [] : [{ song, constant, level: CUSTOM_LEVELS[index]!, index }],
      ),
    )
    .sort((a, b) => b.constant - a.constant);
const coversOf = (songs: (CatalogSong | CustomSong)[]) =>
  [...new Set(hardest(songs).map(({ song }) => song))]
    .slice(0, 6)
    .map((song) => songCover(song, "full"));

async function posterOf(slug: string) {
  const shown = (await notes()).find((note) => note.slug === slug)?.shown;
  return shown && `/releases/${shown.poster}`;
}

const linked = (pages: { title: string; summary: string }[]) =>
  pages.slice(0, ROWS).map(({ title, summary }) => ({ title, note: summary }));

async function players(t: Messages, by: "rks" | "points"): Promise<PageShown> {
  const ranked = await playerRanking(ROWS, 0, "", false, by, "");
  return {
    title: t.tabs.leaderboard,
    text: t.leaderboard.description,
    chips: [by === "rks" ? "RKS" : t.leaderboard.points],
    rows: ranked.players.map(({ rank, player, rks, points }) => ({
      avatar: avatarUrl(player.avatar),
      title: `${rank}. ${tagOf(player)}`,
      value: by === "rks" ? rks.toFixed(2) : String(Math.round(points)),
    })),
  };
}

function playing({ locked, chart }: RoomSummary, t: Messages) {
  if (locked) return t.rooms.password;
  return chart
    ? `${chart.title ?? catalogSong(chart.id)?.title ?? chart.id} (${chart.level})`
    : t.rooms.picking;
}

async function ideas(t: Messages, kind: Kind): Promise<PageShown> {
  const open = (await ideasOf(kind)).filter((idea) => OPEN.includes(idea.stage));
  return {
    title: kind === "bugs" ? t.roadmap.kinds.bugs : t.roadmap.title,
    text: kind === "bugs" ? t.roadmap.bugsDescription : t.roadmap.description,
    rows: open.slice(0, ROWS).map(({ title, stage, votes }) => ({
      badge: [t.roadmap.stages[stage], ...stageInk(kind, stage)],
      title,
      value: votes ? `+${votes}` : undefined,
    })),
  };
}

const posted =
  (slug: string, said: (t: Messages) => [title: string, text: string]) => async (t: Messages) => {
    const [title, text] = said(t);
    return { title, text, poster: await posterOf(slug) };
  };

const PAGES: Record<string, (t: Messages) => PageShown | Promise<PageShown>> = {
  leaderboard: (t) => players(t, "rks"),
  "leaderboard/points": (t) => players(t, "points"),
  "leaderboard/fan": async (t) => ({
    title: t.leaderboard.fanCharts,
    text: t.leaderboard.fanDescription,
    rows: (await fanCharts("", ROWS, 0, false)).charts.map(
      ({ title, level, worth, charter, site }) => ({
        badge: levelBadge(level, fanWorth(worth)),
        title,
        note: `${charter} · ${FAN_SITES[site]}`,
      }),
    ),
  }),
  roadmap: (t) => ideas(t, "suggestions"),
  "roadmap/bugs": (t) => ideas(t, "bugs"),
  rooms: async (t) => {
    const open = openRooms();
    const text = t.rooms.intro;
    if (open.length)
      return {
        title: t.tabs.rooms,
        text,
        chips: [t.home.openRooms(open.length)],
        rows: open.slice(0, ROWS).map((room) => ({
          title: room.name,
          note: playing(room, t),
          value: `${room.players}/${roomSize(room)}`,
        })),
      };
    return {
      title: t.tabs.rooms,
      text,
      chips: [t.rooms.played],
      rows: (await playedRooms(0)).items.slice(0, ROWS).map((room) => ({
        title: room.name,
        note: room.players.map(({ name }) => name).join(", "),
        value: t.rooms.matchCount(room.matches),
      })),
    };
  },
  charts: (t) => ({
    title: t.tabs.charts,
    text: t.constants.intro,
    chips: [t.chapter.songs(catalogSongs.length), t.constants.count(String(catalogTotal))],
    covers: coversOf(catalogSongs),
  }),
  "charts/constants": (t) => ({
    title: t.constants.title,
    text: t.constants.intro,
    rows: hardest(catalogSongs)
      .slice(0, ROWS)
      .map(({ song, constant, level, index }) => ({
        cover: songCover(song, "thumb"),
        badge: levelBadge(level, constant.toFixed(1)),
        title: song.title,
        note: song.charters[index] ?? undefined,
      })),
  }),
  releases: async (t) => ({
    title: t.releasesPage.title,
    text: t.releasesPage.description,
    rows: (await notes()).slice(0, ROWS).map((note) => ({
      cover: note.shown && `/releases/${note.shown.poster}`,
      title: note.title,
      note: releaseTag(note),
    })),
  }),
  phigrospp: async (t) => ({
    title: "Phigros++",
    text: t.pppPage.description,
    rows: await Promise.all(
      Object.entries(t.home.features)
        .slice(0, ROWS)
        .map(async ([slug, { title }]) => ({ cover: await posterOf(slug), title })),
    ),
  }),
  rks: (t) => ({
    title: t.rks.title,
    text: t.rks.description,
    chips: [t.rks.onChart("16.0")],
    rows: [100, 99.5, 99, 98, 95, 90, 80].map((accuracy) => ({
      title: `${accuracy}%`,
      value: chartRks(accuracy, 16).toFixed(2),
    })),
  }),
  docs: () => ({
    title: DOCS_NAME,
    text: DOCS_ABOUT,
    rows: linked(docs.groups[0]!.pages),
  }),
  editor: (t) => ({
    title: t.seo.editorTitle,
    text: t.seo.editorDescription,
    poster: "/readme/editor.webp",
  }),
  records: (t) => ({
    title: t.seo.recordsTitle,
    text: t.seo.recordsDescription,
    poster: "/readme/overview.webp",
  }),
  "cloud-save": posted("bring-your-save-over", (t) => [t.cloudSave.title, t.cloudSave.description]),
  rebuild: posted("bring-your-save-over", (t) => [t.rebuild.title, t.rebuild.description]),
  devices: posted("sync-and-profile", (t) => [t.tabs.devices, t.seo.devicesDescription]),
  friends: posted("friends-and-queues", (t) => [
    t.tabs.friends,
    t.home.features["friends-and-queues"].text,
  ]),
  link: posted("discord-status", () => [
    "Link Discord",
    "Link your Discord account to your phigros.tools profile.",
  ]),
};

// the guides of what Phigros++ has, by the release note whose picture shows it
const GUIDES: Record<string, string> = {
  editor: "chart-editor",
  "fan-charts": "phira",
  friends: "friends-and-queues",
  modifiers: "modifiers",
  "phigros-tools": "sync-and-profile",
  replays: "replays-and-leaderboard",
  rooms: "rooms",
  tournaments: "tournaments",
};

// a page of the docs shows a picture of what it's about, its first code, its sections, or the pages around it
async function guide(path: string): Promise<PageShown | undefined> {
  const page = pages[path];
  if (!page) return undefined;
  const { title, summary: text, blocks } = page;
  const codes = blocks.filter((block) => block.kind === "code");
  const code = (codes.find(({ lang }) => lang === "lua") ?? codes[0])?.text;
  const poster = GUIDES[path] && (await posterOf(GUIDES[path]));
  if (poster) return { title, text, poster };
  if (code) return { title, text, code };
  const sections = blocks.flatMap((block) =>
    block.kind === "heading" ? [{ title: block.spans.map(({ text }) => text).join("") }] : [],
  );
  const around =
    docs.groups.find((group) => group.title === title) ??
    docs.groups.find((group) => group.pages.some(({ slug }) => slug === path))!;
  return {
    title,
    text,
    rows: sections.length > 2 ? sections.slice(0, ROWS) : linked(around.pages),
  };
}

function chapterOf(slug: string, t: Messages): PageShown | undefined {
  const title = chapterOfSlug(slug);
  if (!title) return undefined;
  const songs = [...catalogSongs, ...customSongs].filter(({ chapter }) => chapter === title);
  const charts = hardest(songs);
  const top = charts[0];
  return {
    title,
    text: t.chapter.intro(title, songs.length, charts.length),
    chips: top && [`${top.song.title} ${top.level} ${top.constant.toFixed(1)}`],
    covers: coversOf(songs),
  };
}

const MATCHES = 8; // of a bracket's first round shown, the others being the way from them

// the bracket from the round being played, and the last three rounds at least
function bracketOf(view: TournamentView, t: Messages): Round[] {
  const names = new Map(view.players.map(({ player }) => [player.id, player.name]));
  const champion = championOf(view)?.id;
  const matches = view.matches.filter(({ third }) => !third);
  const last = Math.log2(view.size);
  const playing = Math.min(
    last,
    ...matches.filter(({ state }) => state !== "done").map(({ round }) => round),
  );
  const first = Math.max(1, Math.min(playing, last - 2));
  const shown = Math.min(MATCHES, view.size / 2 ** first);
  return Array.from({ length: Math.log2(shown) + 1 }, (_, at) => ({
    name: roundOf(t, { size: view.size / 2 ** (first + at - 1) }),
    matches: matches
      .filter(({ round, slot }) => round === first + at && slot < shown / 2 ** at)
      .sort((a, b) => a.slot - b.slot)
      .map(({ a, b, state, winner, why, result }) => ({
        live: state === "open" || state === "live",
        champion: winner !== null && winner === champion,
        sides: (why === "bye" ? [winner, null] : [a, b]).map((id) => ({
          name: names.get(id ?? "") ?? (why === "bye" ? t.tournaments.bye : ""),
          value:
            id && result?.rounds.length ? `${(result.totals[id] ?? 0).toFixed(1)}%` : undefined,
          won: id !== null && id === winner,
        })),
      })),
  }));
}

async function tournament(id: string, t: Messages): Promise<PageShown | undefined> {
  const view = await tournamentView(id.toUpperCase());
  if (!view) return undefined;
  const champion = championOf(view);
  return {
    title: view.name,
    text: t.tournaments.hosted(tagOf(view.host)),
    chips: [
      champion
        ? t.rooms.duel.wins(champion.name)
        : t.tournaments.states[view.paused ? "paused" : view.state],
      t.rooms.players(view.players.length, view.cap),
    ],
    // who entered, until the bracket is drawn
    ...(view.matches.length
      ? { bracket: bracketOf(view, t) }
      : {
          rows: view.players.slice(0, ROWS).map(({ player, rks }) => ({
            avatar: avatarUrl(player.avatar),
            title: tagOf(player),
            value: rks.toFixed(2),
          })),
        }),
  };
}

const FOLDERS = { docs: guide, "charts/chapters": chapterOf, tournaments: tournament };

/** what the card of the page at `path` shows, nothing for one that has none */
export async function pageShown(path: string, locale: Locale): Promise<PageShown | undefined> {
  const t = messagesOf(locale);
  const [, folder, rest] = /^(docs|charts\/chapters|tournaments)\/(.+)$/.exec(path) ?? [];
  const shown = await (folder
    ? FOLDERS[folder as keyof typeof FOLDERS](rest!, t)
    : PAGES[path]?.(t));
  if (!shown) return undefined;
  // its first sentence, the link's own description says the rest
  const [first] = new Intl.Segmenter(locale, { granularity: "sentence" }).segment(shown.text);
  return {
    ...shown,
    text: first!.segment.trim(),
    rows: shown.rows?.length ? shown.rows : undefined,
  };
}

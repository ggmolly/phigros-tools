import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import {
  type CatalogSong,
  catalogChapters,
  catalogSong,
  catalogSongs,
  constantOf,
  searchFold,
  songLevels,
} from "../../src/catalog";
import { score7 } from "../../src/components/primitives";
import { FAN_SITES, fanSource } from "../../src/fancharts";
import { messagesOf } from "../../src/i18n/messages";
import { LEVEL_COLORS, LEVELS, type LevelName } from "../../src/modules";
import { CARD_PLACES, PLAYS_PAGE, type Play, type PlayerProfile, tagOf } from "../../src/plays";
import { roomSize } from "../../src/rooms";
import { DISCORD, DOCS } from "../../src/seo";
import { SITE } from "../../src/site";
import { cached } from "../cache";
import { renderPlaysCard, renderRoomCard } from "../cards/chart";
import { cut } from "../cards/draw";
import { renderModCard, renderModsCard } from "../cards/lead";
import { renderPageCard } from "../cards/pages";
import { config } from "../config";
import { db } from "../db";
import { docs, pages, sectionOf } from "../docs";
import { fanCharts, fanPlays } from "../fancharts";
import { GAME_DIR } from "../game";
import { build } from "../log";
import { listedMods } from "../mods";
import { pageShown } from "../pages";
import { keyOf, playerId } from "../players";
import { firstsOf, latestFirsts, profilePage } from "../profiles";
import { chartPlays, playerRanking } from "../replays";
import { openRooms, roomPage } from "../rooms";
import { notesOf } from "./data";
import { buttons, card, LINES, linked, plain, said } from "./discord";
import type { Answers, Asked } from "./index";
import { WORDS as t } from "./words";

const FOUND = 25; // the choices Discord shows under what is typed
const ID = /^[0-9a-f]{12}$/;

type Choice = { name: string; value: string };

export const songs = (q: string): Choice[] => {
  const folded = searchFold(q);
  return catalogSongs
    .filter((song) =>
      searchFold(song.title, song.artist, ...(song.romanized ?? [])).includes(folded),
    )
    .slice(0, FOUND)
    .map(({ id, title }) => ({ name: title, value: id }));
};

const playersNamed = async (q: string): Promise<Choice[]> =>
  (await playerRanking(FOUND, 0, q.slice(0, 64), false, "rks", "")).players.map(({ player }) => ({
    name: tagOf(player),
    value: player.id,
  }));

// the player named by the option, else the one linked to who asks. a string is what to answer instead
export async function subject(
  asked: Asked,
  option: "player" | "with" = "player",
): Promise<PlayerProfile | string> {
  const typed = asked.text(option);
  const id = typed
    ? ID.test(typed)
      ? typed
      : (await playersNamed(typed))[0]?.value
    : asked.link.player && playerId(asked.link.player);
  if (!typed && !id) return t.say.needLink;
  return (id && (await profilePage(id))) || t.say.noPlayer;
}

export const songOf = (asked: Asked): CatalogSong | undefined => {
  const typed = asked.text("song") ?? "";
  return catalogSong(typed) ?? catalogSong(songs(typed)[0]?.value ?? "");
};

const matching = (q: string, ...fields: string[]) => searchFold(...fields).includes(searchFold(q));

// what each option suggests as it's typed
export const COMPLETE: Record<string, (q: string, asked: Asked) => Choice[] | Promise<Choice[]>> = {
  player: playersNamed,
  with: playersNamed,
  song: songs,
  background: (q) => [
    ...["random", "profile"]
      .filter((name) => name.startsWith(q.toLowerCase()))
      .map((name) => ({ name, value: name })),
    ...songs(q),
  ],
  chapter: (q) =>
    catalogChapters.filter((name) => matching(q, name)).map((name) => ({ name, value: name })),
  chart: async (q) =>
    (await fanCharts(q, FOUND, 0, false)).charts.map((chart) => ({
      name: `${chart.title} [${chart.level}] ${chart.charter}`,
      value: chart.board,
    })),
  room: () => openRooms().map(({ id, name }) => ({ name, value: id })),
  mod: (q) =>
    listedMods()
      .filter((mod) => matching(q, mod.name, mod.repo))
      .map((mod) => ({ name: mod.name, value: mod.repo })),
  query: (q) => [
    ...docs.groups
      .flatMap((group) => group.pages)
      .filter((page) => matching(q, page.title, page.summary))
      .map((page) => ({ name: page.title, value: page.slug })),
    ...docs.symbols
      .filter((symbol) => matching(q, symbol.name))
      .map((symbol) => ({ name: symbol.name, value: `${symbol.page}#${symbol.anchor}` })),
  ],
};

// the game's loading screen tips (scripts/build-catalog.ts), by language
const tips = cached(
  async (): Promise<Record<string, string[]>> => {
    try {
      return JSON.parse(readFileSync(`${GAME_DIR}/tips.json`, "utf8"));
    } catch {
      return {};
    }
  },
  { always: true, ttl: 0 },
);

const players = cached(async () => {
  const [{ count }] = await db.execute<{ count: number }>(
    sql`select count(*)::int count from players where rks > 0`,
  );
  return count;
});

const place = (rank: number | null) => (rank ? ` (#${rank})` : "");
/** where a player stands, the first line of every embed about them */
export const standing = ({ rks, rank, points, pointsRank }: PlayerProfile) =>
  `${t.card.rks} **${rks.toFixed(2)}**${place(rank)} · ${t.card.points} **${Math.round(points)}**${place(pointsRank)}`;

// the best plays of a board, each with its replay to watch
type Led = Pick<Play, "rank" | "player" | "total" | "accuracy"> & { replay?: string | null };
const leading = ({ count, plays }: { count: number; plays: Led[] }) => [
  ...plays
    .slice(0, LINES)
    .map(({ rank, player, total, accuracy, replay }) =>
      [
        `${rank}. ${linked(tagOf(player), `/players/${player.id}`)} **${score7(total)}**`,
        `${accuracy.toFixed(2)}%`,
        ...(replay ? [linked(t.say.watch, `/replays/${replay}`)] : []),
      ].join(" · "),
    ),
  count > LINES && t.say.of(count),
];

/** a song's facts, and its chart's at `level` */
export const songFacts = (song: CatalogSong, level: string) => {
  const index = LEVELS.indexOf(level as LevelName);
  const notes = notesOf({ songId: song.id, levelIndex: index });
  const charter = song.charters[index];
  return [
    `${plain(song.artist)} · ${song.chapter}`,
    [charter && t.say.by(plain(charter)), notes && t.say.notes(notes)].filter(Boolean).join(" · "),
  ];
};

const BOARDS = { all: 0, verified: 1, mods: 2 } as const;
const BOARD_QUERY = ["", "?verified=1", "?mods=1"];
const colour = (level: string) => Number.parseInt(LEVEL_COLORS[level]!.slice(1), 16);

export const SITE_ANSWERS: Answers<
  "help" | "about" | "tips" | "rooms" | "chart" | "fan" | "room" | "mods" | "docs" | "firsts"
> = {
  help: async () => ({
    ...said({
      title: t.say.helpTitle,
      path: "/",
      lines: [
        t.say.help,
        ...Object.entries(t.commands).map(([name, about]) => `\`/${name}\` ${about}`),
      ],
    }),
    components: buttons([t.say.get, `${SITE}/phigrospp`], ["Discord", DISCORD]),
  }),
  about: async () => ({
    ...said({
      title: "phigros.tools",
      path: "/",
      lines: [
        messagesOf("en").seo.siteDescription,
        "",
        t.say.about(build, (await players()).toLocaleString("en-US")),
      ],
    }),
    components: buttons(
      ["phigros.tools", SITE],
      ["Add the bot", `https://discord.com/oauth2/authorize?client_id=${config.discord_app}`],
      ["Discord", DISCORD],
    ),
  }),
  tips: async () => {
    const shown = (await tips()).en;
    return shown?.length
      ? { content: shown[Math.floor(Math.random() * shown.length)] }
      : t.say.noTips;
  },
  rooms: async () => {
    const rooms = openRooms();
    if (!rooms.length) return t.say.noRooms;
    const lines = rooms.map(({ id, name, locked, playing, players, chart }) => {
      const song = plain(
        (chart && (catalogSong(chart.song)?.title ?? chart.title)) || t.say.aChart,
      );
      const state = locked ? t.say.locked : playing ? t.say.playing(song) : t.say.waiting(song);
      return `- ${linked(name, `/rooms/${id}`)}: ${t.say.room(players, state)}`;
    });
    return said({ title: t.say.rooms, path: "/rooms", lines });
  },
  chart: async (asked) => {
    const song = songOf(asked);
    if (!song) return t.say.noSong;
    const levels: string[] = songLevels(song.id);
    const level = asked.text("level") ?? levels.at(-1)!;
    if (!levels.includes(level)) return t.say.noChart;
    const board = BOARDS[(asked.text("board") ?? "all") as keyof typeof BOARDS];
    return async () => {
      const plays = await chartPlays(board, song.id, level, CARD_PLACES, 0, "");
      return card(
        await renderPlaysCard(song.id, level, plays),
        `/charts/${encodeURIComponent(song.id)}/plays/${level}${BOARD_QUERY[board]}`,
        {
          title: `${song.title} [${level} ${constantOf(song, level)!.toFixed(1)}]`,
          color: colour(level),
          lines: [...songFacts(song, level), ...leading(plays)],
        },
      );
    };
  },
  fan: async ({ text }) => {
    const plays = await fanPlays(text("chart")!, PLAYS_PAGE, 0, false, "");
    const chart = plays.chart;
    if (!chart) return t.say.noChart;
    return async () =>
      card(
        await renderPlaysCard("", chart.level, plays, chart),
        `/leaderboard/fan/${chart.board}`,
        {
          title: `${chart.title} [${chart.level}]`,
          lines: [
            `${plain(chart.composer)} · ${t.say.by(plain(chart.charter))}`,
            `[${FAN_SITES[chart.site]}](${fanSource(chart)})`,
            ...leading(plays),
          ],
        },
      );
  },
  room: async ({ text }) => {
    const page = await roomPage(text("room")!.toUpperCase());
    if (!page) return t.say.noRooms;
    const [latest] = page.matches;
    const facts = [
      page.open
        ? messagesOf("en").rooms.players(page.open.players, roomSize(page.open))
        : messagesOf("en").rooms.closed,
      latest &&
        t.say.latest(`${plain(catalogSong(latest.song)?.title ?? latest.song)} [${latest.level}]`),
      ...leading({ count: 0, plays: latest?.plays ?? [] }),
    ];
    return async () =>
      card(await renderRoomCard(page), `/rooms/${page.id}`, { title: page.name, lines: facts });
  },
  mods: async ({ text }) => {
    const mods = listedMods();
    const mod = mods.find(({ repo }) => repo === text("mod"));
    if (!mods.length) return messagesOf("en").modsPage.empty;
    return async () =>
      mod
        ? card(await renderModCard(mod), `/mods/${mod.repo}`, {
            title: mod.name,
            lines: [
              plain(mod.description),
              `${plain(mod.author)} · ${mod.version}${mod.needs ? ` · ${messagesOf("en").modsPage.needs(mod.needs)}` : ""}`,
            ],
          })
        : card(await renderModsCard(mods), "/mods", {
            title: "Mods",
            lines: mods
              .slice(0, 12)
              .map(
                ({ name, repo, description }) =>
                  `- ${linked(name, `/mods/${repo}`)}: ${plain(cut(description, 120))}`,
              ),
          });
  },
  docs: async ({ text }) => {
    const [page, anchor] = text("query")!.split("#");
    const found = docs.groups.flatMap((group) => group.pages).find(({ slug }) => slug === page);
    const symbol = anchor && docs.symbols.find((s) => s.page === page && s.anchor === anchor);
    if (!found) return t.say.noPlays;
    if (symbol)
      return said({
        title: `${symbol.name} · ${found.title}`,
        path: `${DOCS}/${page}#${anchor}`,
        lines: [sectionOf(symbol)],
      });
    return async () =>
      card(await renderPageCard((await pageShown(`docs/${page}`, "en"))!), `${DOCS}/${page}`, {
        title: found.title,
        lines: [plain(pages[page!]!.about)],
      });
  },
  firsts: async (asked) => {
    let firsts = await latestFirsts();
    if (asked.text("player")) {
      const profile = await subject(asked);
      if (typeof profile === "string") return profile;
      firsts = await firstsOf((await keyOf(profile.player.id))!, 10);
    }
    if (!firsts.length) return t.say.noPlays;
    const lines = firsts.map(({ player, song, level, score, replay }) => {
      const title = `${catalogSong(song)?.title ?? song} [${level}]`;
      const path = replay
        ? `/replays/${replay}`
        : `/charts/${encodeURIComponent(song)}/plays/${level}`;
      return `- ${linked(title, path)} **${score7(score)}** · ${linked(tagOf(player), `/players/${player.id}`)}`;
    });
    return said({ title: t.say.firsts, path: "/leaderboard", lines });
  },
};

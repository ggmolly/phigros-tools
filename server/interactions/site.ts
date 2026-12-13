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
import type { Docs } from "../../src/docs";
import built from "../../src/docs.json";
import { messagesOf } from "../../src/i18n/messages";
import { LEVEL_COLORS } from "../../src/modules";
import { CARD_PLACES, PLAYS_PAGE, type PlayerProfile, tagOf } from "../../src/plays";
import { DISCORD, DOCS } from "../../src/seo";
import { SITE } from "../../src/site";
import { cached } from "../cache";
import { renderPlaysCard, renderRoomCard } from "../cards/chart";
import { renderModCard, renderModsCard } from "../cards/lead";
import { config } from "../config";
import { db } from "../db";
import { fanCharts, fanPlays } from "../fancharts";
import { GAME_DIR } from "../game";
import { build } from "../log";
import { listedMods } from "../mods";
import { keyOf, playerId } from "../players";
import { firstsOf, latestFirsts, profilePage } from "../profiles";
import { chartPlays, playerRanking } from "../replays";
import { openRooms, roomPage } from "../rooms";
import { buttons, card } from "./discord";
import type { Answers, Asked } from "./index";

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
  (await playerRanking(FOUND, 0, q.slice(0, 64), false, "rks")).players.map(({ player }) => ({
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
  if (!typed && !id) return asked.t.say.needLink;
  return (id && (await profilePage(id))) || asked.t.say.noPlayer;
}

export const songOf = (asked: Asked): CatalogSong | undefined => {
  const typed = asked.text("song") ?? "";
  return catalogSong(typed) ?? catalogSong(songs(typed)[0]?.value ?? "");
};

const docs = built as Docs;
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

const BOARDS = { all: 0, verified: 1, mods: 2 } as const;
const BOARD_QUERY = ["", "?verified=1", "?mods=1"];
const colour = (level: string) => Number.parseInt(LEVEL_COLORS[level]!.slice(1), 16);

export const SITE_ANSWERS: Answers<
  "help" | "about" | "tips" | "rooms" | "chart" | "fan" | "room" | "mods" | "docs" | "firsts"
> = {
  help: async ({ t }) => ({
    content: t.say.help,
    components: buttons([t.say.get, `${SITE}/phigrospp`], ["Discord", DISCORD]),
  }),
  about: async ({ t, locale }) => ({
    content: t.say.about(build, (await players()).toLocaleString(locale)),
    components: buttons(
      ["phigros.tools", SITE],
      ["Add the bot", `https://discord.com/oauth2/authorize?client_id=${config.discord_app}`],
      ["Discord", DISCORD],
    ),
  }),
  tips: async ({ t, locale }) => {
    const all = await tips();
    const shown = all[locale] ?? all.en;
    return shown?.length
      ? { content: shown[Math.floor(Math.random() * shown.length)] }
      : t.say.noTips;
  },
  rooms: async ({ t }) => {
    const rooms = openRooms();
    if (!rooms.length) return t.say.noRooms;
    const lines = rooms.map(({ id, name, locked, playing, players, chart }) => {
      const song = (chart && (catalogSong(chart.song)?.title ?? chart.title)) || t.say.aChart;
      const state = locked ? t.say.locked : playing ? t.say.playing(song) : t.say.waiting(song);
      return `- [${name}](${SITE}/rooms/${id}): ${t.say.room(players, state)}`;
    });
    return {
      embeds: [{ title: t.say.rooms, url: `${SITE}/rooms`, description: lines.join("\n") }],
    };
  },
  chart: async (asked) => {
    const { t, locale } = asked;
    const song = songOf(asked);
    if (!song) return t.say.noSong;
    const levels: string[] = songLevels(song.id);
    const level = asked.text("level") ?? levels.at(-1)!;
    if (!levels.includes(level)) return t.say.noChart;
    const board = BOARDS[(asked.text("board") ?? "all") as keyof typeof BOARDS];
    return async () => {
      const plays = await chartPlays(board, song.id, level, CARD_PLACES, 0);
      return card(
        t,
        await renderPlaysCard(song.id, level, plays),
        `/charts/${encodeURIComponent(song.id)}/plays/${level}${BOARD_QUERY[board]}`,
        {
          title: `${song.title} [${level} ${constantOf(song, level)!.toFixed(1)}]`,
          description: t.say.ranked(plays.count.toLocaleString(locale)),
          color: colour(level),
        },
      );
    };
  },
  fan: async ({ t, text }) => {
    const plays = await fanPlays(text("chart")!, PLAYS_PAGE, 0, false);
    const chart = plays.chart;
    if (!chart) return t.say.noChart;
    return async () =>
      card(
        t,
        await renderPlaysCard("", chart.level, plays, chart),
        `/leaderboard/fan/${chart.board}`,
        {
          title: `${chart.title} [${chart.level}]`,
          description: chart.charter,
        },
      );
  },
  room: async ({ t, text }) => {
    const page = await roomPage(text("room")!.toUpperCase());
    if (!page) return t.say.noRooms;
    return async () =>
      card(t, await renderRoomCard(page), `/rooms/${page.id}`, { title: page.name });
  },
  mods: async ({ t, text, locale }) => {
    const mods = listedMods();
    const mod = mods.find(({ repo }) => repo === text("mod"));
    if (!mods.length) return messagesOf(locale).modsPage.empty;
    return async () =>
      mod
        ? card(t, await renderModCard(mod), `/mods/${mod.repo}`, {
            title: mod.name,
            description: mod.description,
          })
        : card(t, await renderModsCard(mods), "/mods", { title: t.commands.mods });
  },
  docs: async ({ t, text }) => {
    const [page, anchor] = text("query")!.split("#");
    const found = docs.groups.flatMap((group) => group.pages).find(({ slug }) => slug === page);
    const symbol = anchor && docs.symbols.find((s) => s.page === page && s.anchor === anchor);
    if (!found) return t.say.noPlays;
    return {
      embeds: [
        {
          title: symbol ? `${symbol.name} · ${found.title}` : found.title,
          description: found.summary,
          url: `${DOCS}/${page}${symbol ? `#${anchor}` : ""}`,
        },
      ],
    };
  },
  firsts: async (asked) => {
    const { t } = asked;
    let firsts = await latestFirsts();
    if (asked.text("player")) {
      const profile = await subject(asked);
      if (typeof profile === "string") return profile;
      firsts = await firstsOf((await keyOf(profile.player.id))!, 10);
    }
    if (!firsts.length) return t.say.noPlays;
    const lines = firsts.map(({ player, song, level, score, replay }) => {
      const title = catalogSong(song)?.title ?? song;
      const url = replay
        ? `${SITE}/replays/${replay}`
        : `${SITE}/charts/${encodeURIComponent(song)}/plays/${level}`;
      return `- [${title} [${level}]](${url}) ${score7(score)}, ${tagOf(player)}`;
    });
    return { embeds: [{ title: t.say.firsts, description: lines.join("\n") }] };
  },
};

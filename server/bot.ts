import { eq, sql } from "drizzle-orm";
import { getRouterParam, type H3Event, HTTPError } from "nitro/h3";
import { ANSWERED, type Asked, type Totals } from "../src/bot";
import { catalogSong, catalogSongs, isLevel, searchFold, songLevels } from "../src/catalog";
import { newer } from "../src/errors";
import { LEVELS } from "../src/modules";
import { tagOf } from "../src/plays";
import { seal } from "../src/signing";
import { DONE, did } from "./admin";
import { signed } from "./auth";
import { config } from "./config";
import { db } from "./db";
import { postId } from "./discord";
import { build } from "./log";
import { profilePage } from "./profiles";
import { latest } from "./releases";
import { chartPlays, playerRanking } from "./replays";
import { gone, known, replied, synced } from "./roadmap";
import { openRooms } from "./rooms";
import { error_posts } from "./schema";
import { site } from "./tell";

const FOUND = 25; // the choices Discord shows under what is typed

// what the Discord bot asks by name (src/bot.ts)
const ASKED: { [W in keyof Asked]: (query: Asked[W][0]) => Asked[W][1] | Promise<Asked[W][1]> } = {
  // unlisted players count too, and notes are counted as /admin counts them
  stats: async () => {
    const [totals] = await db.execute(
      sql`select (select count(*) from players where rks > 0)::int players,
        coalesce(sum(perfect + good), 0)::float notes, coalesce(sum(duration), 0)::float seconds from plays`,
    );
    return totals as Totals;
  },
  players: async ({ q }) =>
    (await playerRanking(FOUND, 0, String(q).slice(0, 64), false)).players.map(({ player }) => ({
      id: player.id,
      name: tagOf(player),
    })),
  songs: ({ q }) => {
    const folded = searchFold(String(q));
    return catalogSongs
      .filter((song) =>
        searchFold(song.title, song.artist, ...(song.romanized ?? [])).includes(folded),
      )
      .slice(0, FOUND)
      .map(({ id, title }) => ({ id, name: title }));
  },
  player: async ({ id }) => {
    const profile = await profilePage(String(id));
    return profile
      ? { id, name: tagOf(profile.player), rks: profile.rks, rank: profile.rank }
      : null;
  },
  chart: async ({ song, level }) => {
    const found = catalogSong(String(song));
    if (!found || !isLevel(level) || !songLevels(found.id).includes(level)) return null;
    const { count } = await chartPlays(0, found.id, level, 1, 0);
    return { title: found.title, constant: found.constants[LEVELS.indexOf(level)]!, plays: count };
  },
  rooms: openRooms,
  mark: async ({ source, id, state, version, by }) => {
    const posts = await db
      .select({ message: error_posts.message })
      .from(error_posts)
      .where(eq(error_posts.source, source));
    const message = posts.find((post) => postId(post.message) === id)?.message;
    if (message === undefined) throw HTTPError.status(404);
    // "fixed in next" means after the latest release, or after a newer version that already has the error
    const after =
      source === "game"
        ? [(await latest()) ?? "", version].reduce((a, b) => (newer(b, a) ? b : a))
        : build;
    const text = JSON.stringify({ source, message, state, version: after });
    await DONE.mark(text, { id: by });
    did({ id: by }, "mark", text);
    return { version: after };
  },
  idea: synced,
  replied,
  ideas: known,
  gone,
};

// signed like the game's by the bot's key only. the sealed answer carries the request's nonce, so the bot
// knows it's the site's and for this request
export async function asked(event: H3Event) {
  const { key, body } = await signed(event);
  if (!site || Buffer.from(key).toString("hex") !== config.bot_key) throw HTTPError.status(403);
  const what = getRouterParam(event, "what") as keyof Asked;
  if (!Object.hasOwn(ASKED, what)) throw HTTPError.status(404);
  const { nonce, ...query } = JSON.parse(new TextDecoder().decode(body));
  const answer = await (ASKED[what] as (query: unknown) => unknown)(query);
  const text = new TextEncoder().encode(JSON.stringify({ nonce, answer }));
  return new Response(await seal(await site, ANSWERED, text));
}

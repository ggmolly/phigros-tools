import { eq, sql } from "drizzle-orm";
import { getRouterParam, type H3Event, HTTPError } from "nitro/h3";
import { ANSWERED, type Asked, type Totals } from "../src/bot";
import { nextOf } from "../src/errors";
import { seal } from "../src/signing";
import { DONE, did } from "./admin";
import { signed } from "./auth";
import { config } from "./config";
import { db } from "./db";
import { postId } from "./discord";
import { build } from "./log";
import { liftDiscord, punishDiscord, runningDiscord } from "./punishments";
import { latest } from "./releases";
import { gone, known, replied, synced } from "./roadmap";
import { error_posts } from "./schema";
import { site } from "./tell";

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
  mark: async ({ source, id, state, version, by }) => {
    const posts = await db
      .select({ message: error_posts.message })
      .from(error_posts)
      .where(eq(error_posts.source, source));
    const message = posts.find((post) => postId(post.message) === id)?.message;
    if (message === undefined) throw HTTPError.status(404);
    const after = nextOf(source, (await latest()) ?? "", [version], build);
    const text = JSON.stringify({ source, message, state, version: after });
    await DONE.mark(text, { id: by });
    did({ id: by }, "mark", text);
    return { version: after };
  },
  idea: synced,
  replied,
  ideas: known,
  gone,
  punished: punishDiscord,
  running: runningDiscord,
  lifted: liftDiscord,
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

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { and, eq, lt } from "drizzle-orm";
import type { Post } from "../src/bot";
import { catalogSong } from "../src/catalog";
import { isBack, shape } from "../src/errors";
import type { Media } from "../src/mods";
import { LEVELS } from "../src/modules";
import { tagOf } from "../src/plays";
import { db } from "./db";
import { notes } from "./releases";
import { chartPlays } from "./replays";
import { error_marks, error_posts } from "./schema";
import { post, site } from "./tell";

// what the worker has the Discord bot post (bot/posts.ts), nothing without the site's key
const TOP = 10; // the places worth a post
const RIVALS = 4; // the players a chart needs before its places are worth a post

/**
 * Posts a verified replay that took a better place in a chart's top 10. `was` is the player's place before it,
 * undefined if they had none.
 */
export async function announceRank(sha256: string, song: string, level: string, was?: number) {
  if (!site) return;
  // an unlisted player isn't in the ranking, so isn't announced either
  const { count, plays } = await chartPlays(0, song, level, TOP, 0);
  const play = plays.find((play) => play.replay === sha256);
  if (count < RIVALS || !play || (was && was <= play.rank)) return;
  const { title, constants } = catalogSong(song)!;
  await post({
    t: "rank",
    sha256,
    song,
    level,
    title,
    constant: constants[LEVELS.indexOf(level as (typeof LEVELS)[number])]!,
    player: tagOf(play.player),
    rank: play.rank,
    was,
    score: play.score,
    accuracy: play.accuracy,
    date: play.date!,
  });
}

const ANNOUNCED = "./data/releases"; // its announced.txt names the notes already posted, a line each
const GALLERY = 4; // the images Discord lays out as one embed's

/**
 * Posts the newest release note Discord hasn't seen yet, once: what was posted is kept in data/, which a deploy
 * leaves alone. The older ones it hasn't seen are taken as told, so a first run or several notes at once make one
 * message. A note the broker didn't take is tried again the next time.
 */
export async function announceReleases() {
  if (!site) return;
  const file = `${ANNOUNCED}/announced.txt`;
  const done = existsSync(file) ? readFileSync(file, "utf8").split("\n") : [];
  const fresh = (await notes()).filter((note) => !done.includes(note.slug));
  if (!fresh[0]) return;
  const { slug, title, summary, phigrospp, installer, blocks } = fresh[0];
  await post({
    t: "release",
    slug,
    title,
    summary,
    phigrospp,
    installer,
    sections: blocks.flatMap((block) =>
      block.kind === "heading" && block.level === 2
        ? [block.spans.map((span) => span.text).join("")]
        : [],
    ),
    posters: blocks
      .filter((block): block is Media => block.kind === "media")
      .slice(0, GALLERY)
      .map(({ poster }) => poster),
  });
  mkdirSync(ANNOUNCED, { recursive: true });
  appendFileSync(file, fresh.map((note) => `${note.slug}\n`).join(""));
}

/**
 * Posts an error /admin would show as new: told for the first time, or seen again in a later version after it was
 * said fixed. Read ones and those still fixed aren't. `version` is the one /admin compares (a build, a release).
 */
export async function announceError(
  error: Omit<Extract<Post, { t: "error" }>, "t" | "fixed" | "date">,
  version: string,
) {
  if (!site) return;
  const message = shape(error.message);
  const of = and(eq(error_marks.source, error.source), eq(error_marks.message, message));
  const [mark] = await db.select().from(error_marks).where(of);
  const date = Date.now();
  const back = mark?.state === "fixed" && isBack(error.source, mark, version, date);
  if (mark && !back) return;
  // the first to tell an error posts it: the others told at once find it taken
  const posting = db.insert(error_posts).values({ source: error.source, message, at: date });
  const [posted] = await (back
    ? posting.onConflictDoUpdate({
        target: [error_posts.source, error_posts.message],
        set: { at: date },
        setWhere: lt(error_posts.at, mark.at),
      })
    : posting.onConflictDoNothing()
  ).returning();
  if (posted) await post({ t: "error", ...error, fixed: back ? mark.version : undefined, date });
}

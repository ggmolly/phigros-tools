import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { and, eq, lt } from "drizzle-orm";
import type { Post } from "../src/bot";
import { catalogSong, constantOf } from "../src/catalog";
import { isBack, shape } from "../src/errors";
import type { Media } from "../src/mods";
import { CARD_PLACES, tagOf } from "../src/plays";
import { db } from "./db";
import { isBeta, latestBeta, notes } from "./releases";
import { chartPlays } from "./replays";
import { error_marks, error_posts } from "./schema";
import { post, site } from "./tell";

// what the worker has the Discord bot post (bot/posts.ts), nothing without the site's key
const RIVALS = 4; // the players a chart needs before its places are worth a post

// `was` is the player's place before, undefined if they had none
export async function announceRank(sha256: string, song: string, level: string, was?: number) {
  if (!site) return;
  // an unlisted player isn't in the ranking, so isn't announced either
  const { count, plays } = await chartPlays(0, song, level, CARD_PLACES, 0, "");
  const play = plays.find((play) => play.replay === sha256);
  if (count < RIVALS || !play || (was && was <= play.rank)) return;
  const found = catalogSong(song)!;
  await post({
    t: "rank",
    sha256,
    song,
    level,
    title: found.title,
    constant: constantOf(found, level)!,
    player: tagOf(play.player),
    rank: play.rank,
    was,
    score: play.score,
    accuracy: play.accuracy,
    date: play.date!,
  });
}

const ANNOUNCED = "./data/releases"; // its announced.txt names the notes and the betas already posted, a line each
const GALLERY = 4; // the images Discord lays out as one embed's

// older unseen notes count as told, so a first run makes one message. what was posted is kept in data/,
// which a deploy leaves alone, and a note the broker refused is tried again next time
export async function announceReleases() {
  if (!site) return;
  const file = `${ANNOUNCED}/announced.txt`;
  const done = existsSync(file) ? readFileSync(file, "utf8").split("\n") : [];
  const posted = (names: string[]) => {
    mkdirSync(ANNOUNCED, { recursive: true });
    appendFileSync(file, names.map((name) => `${name}\n`).join(""));
  };
  const version = await latestBeta();
  if (version?.includes("-beta.") && !done.includes(version)) {
    await post({ t: "beta", version });
    posted([version]);
  }
  // a beta was told above, its note is once it's the release's
  const fresh = (await notes()).filter((note) => !isBeta(note) && !done.includes(note.slug));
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
  posted(fresh.map((note) => note.slug));
}

export const postId = (message: string) =>
  createHash("sha256").update(message).digest("hex").slice(0, 32);

// new as /admin shows it: first seen, or seen again in a later version after it was marked fixed
// `version` is what /admin compares (a build, a release)
export async function announceError(
  error: Omit<Extract<Post, { t: "error" }>, "t" | "id" | "fixed" | "date">,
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
  if (posted)
    await post({
      t: "error",
      ...error,
      id: postId(message),
      fixed: back ? mark.version : undefined,
      date,
    });
}

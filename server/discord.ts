import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { catalogSong } from "../src/catalog";
import type { Media } from "../src/mods";
import { LEVELS } from "../src/modules";
import { tagOf } from "../src/plays";
import { notes } from "./releases";
import { chartPlays } from "./replays";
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

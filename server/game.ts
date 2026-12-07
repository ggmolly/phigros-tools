import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { inArray } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { type CustomSong, catalogSongs } from "../src/catalog";
import type { ChartStats } from "../src/chartStats";
import { type Game, game, setGame } from "../src/game";
import { LEVELS } from "../src/modules";
import type { Tally } from "../src/pigeon";
import { decodePhc } from "../src/player/phc";
import { log } from "./log";

// the updater writes each game version to its own folder and points this link at it,
// so the server and the worker never read a half-written one
export const GAME_DIR = process.env.GAME_DIR ?? "./data/game";

const noteCounts = new Map<string, number>();
const notesOf = (path: string) => {
  const real = realpathSync(path);
  let notes = noteCounts.get(real);
  if (notes === undefined) {
    const chart = decodePhc(new Uint8Array(readFileSync(real)));
    notes = chart.judgeLineList.reduce(
      (n, line) => n + line.notesAbove.length + line.notesBelow.length,
      0,
    );
    noteCounts.set(real, notes);
  }
  return notes;
};

// the level's own chart, or one the game swaps in, told apart by its note count
// (望影の方舟Six's <LEVEL>_Error once the Reborn story is done)
export function chartOf(
  song: string,
  level: string,
  play: Pick<Tally, "perfect" | "good" | "bad" | "miss">,
) {
  const notes = play.perfect + play.good + play.bad + play.miss;
  const dir = `${GAME_DIR}/chart-data/${song}`;
  const others = existsSync(dir)
    ? readdirSync(dir).filter((file) => file.startsWith(`${level}_`))
    : [];
  const other = others.find((file) => notesOf(`${dir}/${file}`) === notes);
  return other ? other.slice(0, -".phc".length) : level;
}

// rows a game update brings before the site has the song are kept, and shown once it's known
export const known = (song: AnyPgColumn) =>
  inArray(
    song,
    catalogSongs.map((entry) => entry.id),
  );

const read = (file: string) => JSON.parse(readFileSync(`${GAME_DIR}/${file}`, "utf8"));
let loaded = "";

// the Phigros++ custom chapters scripts/publish-charts.ts writes, which it publishes without a deploy
const CHAPTERS = "./data/chapters";

type ChapterIndex = {
  code: string;
  title: string;
  songs: {
    title: string;
    artist: string;
    illustrator: string;
    cover: string;
    levels: Record<string, { difficulty?: number; charter: string }>;
  }[];
  files: Record<string, string>;
};

// a chapter's songs for the browser, and their chart stats and accents by the url of their folder for the server,
// next to the game's songs by their id
function customChapters(dirs: string[]) {
  const songs: CustomSong[] = [];
  const stats: Record<string, (ChartStats | null)[]> = {};
  const accents: Record<string, string> = {};
  for (const dir of dirs) {
    const index: ChapterIndex = JSON.parse(readFileSync(`${dir}/index.json`, "utf8"));
    const site: { accent: string; stats: (ChartStats | null)[] }[] = JSON.parse(
      readFileSync(`${dir}/site.json`, "utf8"),
    );
    index.songs.forEach((song, place) => {
      // publish-charts.ts writes a song's files to the folder of its cover.jpg, the site's there too
      const folder = `/chapters/${[index.code, ...song.cover.split("/").slice(0, -1)].map(encodeURIComponent).join("/")}/`;
      songs.push({
        title: song.title,
        artist: song.artist,
        illustrator: song.illustrator,
        chapter: index.title,
        code: index.code,
        folder,
        // what the site's files of the song are made from (scripts/chapter-site.ts)
        version: Bun.hash(JSON.stringify([song, index.files[song.cover], site[place]])).toString(
          36,
        ),
        constants: LEVELS.map((level) => song.levels[level]?.difficulty ?? null),
        charters: LEVELS.map((level) => song.levels[level]?.charter ?? null),
        sp: song.levels.SP?.charter,
      });
      stats[folder] = site[place]!.stats;
      accents[folder] = site[place]!.accent;
    });
  }
  return { songs, stats, accents };
}

// made and compressed once per version
export let gameJson = { json: "", br: new Uint8Array(), gzip: new Uint8Array() };

// reloads when the link (or, without the updater, the catalog) or a custom chapter changed, returns whether it did
export function loadGame(): boolean {
  const files = `${realpathSync(GAME_DIR)}:${statSync(`${GAME_DIR}/catalog.json`).mtimeMs}`;
  // rsync makes a chapter's folder before its files
  const chapters = existsSync(CHAPTERS)
    ? readdirSync(CHAPTERS)
        .sort()
        .map((code) => `${CHAPTERS}/${code}`)
        .filter((dir) => existsSync(`${dir}/index.json`) && existsSync(`${dir}/site.json`))
    : [];
  const seen = [
    files,
    ...chapters.flatMap((dir) => [
      statSync(`${dir}/index.json`).mtimeMs,
      statSync(`${dir}/site.json`).mtimeMs,
    ]),
  ].join(":");
  if (seen === loaded) return false;
  const customs = customChapters(chapters);
  const browser = {
    files: Bun.hash(files).toString(36),
    catalog: read("catalog.json"),
    customs: customs.songs,
    palettes: read("palettes.json"),
    avatars: read("avatars.json"),
    keys: read("keys.json"),
  };
  const version = Bun.hash(JSON.stringify(browser)).toString(36);
  const json = JSON.stringify({ version, ...browser });
  gameJson = { json, br: brotliCompressSync(json), gzip: gzipSync(json, { level: 9 }) };
  setGame({
    version,
    ...browser,
    accents: { ...read("accents.json"), ...customs.accents },
    chartStats: { ...read("chart-stats.json").songs, ...customs.stats },
  } satisfies Game);
  loaded = seen;
  log.info("game.loaded", { game: game().catalog.manifest.gameVersion, version });
  return true;
}

export const followGame = (then?: () => void) => setInterval(() => loadGame() && then?.(), 30_000);

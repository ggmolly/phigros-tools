import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { inArray } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { type CustomSong, catalogSongs } from "../src/catalog";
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

function customSongs(indexes: string[]): CustomSong[] {
  return indexes.flatMap((file) => {
    const { code, title, songs, files }: ChapterIndex = JSON.parse(readFileSync(file, "utf8"));
    return songs.map((song) => {
      // publish-charts.ts writes a song's files to the folder of its cover.jpg, its thumb.avif there too
      const folder = `/chapters/${[code, ...song.cover.split("/").slice(0, -1)].map(encodeURIComponent).join("/")}/`;
      return {
        title: song.title,
        artist: song.artist,
        illustrator: song.illustrator,
        chapter: title,
        code,
        folder,
        thumb: `${folder}thumb.avif?v=${files[song.cover]!.slice(0, 8)}`,
        constants: LEVELS.map((level) => song.levels[level]?.difficulty ?? null),
        charters: LEVELS.map((level) => song.levels[level]?.charter ?? null),
        sp: song.levels.SP?.charter,
      };
    });
  });
}

// made and compressed once per version
export let gameJson = { json: "", br: new Uint8Array(), gzip: new Uint8Array() };

// reloads when the link (or, without the updater, the catalog) or a custom chapter changed, returns whether it did
export function loadGame(): boolean {
  const files = `${realpathSync(GAME_DIR)}:${statSync(`${GAME_DIR}/catalog.json`).mtimeMs}`;
  // rsync makes a chapter's folder before its index.json
  const indexes = existsSync(CHAPTERS)
    ? readdirSync(CHAPTERS)
        .sort()
        .map((code) => `${CHAPTERS}/${code}/index.json`)
        .filter((file) => existsSync(file))
    : [];
  const seen = [files, ...indexes.map((file) => statSync(file).mtimeMs)].join(":");
  if (seen === loaded) return false;
  const browser = {
    files: Bun.hash(files).toString(36),
    catalog: read("catalog.json"),
    customs: customSongs(indexes),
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
    accents: read("accents.json"),
    chartStats: read("chart-stats.json").songs,
  } satisfies Game);
  loaded = seen;
  log.info("game.loaded", { game: game().catalog.manifest.gameVersion, version });
  return true;
}

export const followGame = (then?: () => void) => setInterval(() => loadGame() && then?.(), 30_000);

import { createHash } from "node:crypto";
import { existsSync, linkSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import {
  and,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  like,
  lt,
  ne,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { HTTPError } from "nitro/h3";
import { chapterFolder } from "../src/catalog";
import {
  convertFan,
  decodePhc,
  difficultyOf,
  type RawChart,
  type ReplayHeader,
  totalOf,
} from "../src/coo";
import {
  FAN_LEVELS,
  type FanChart,
  type FanCharts,
  type FanPlays,
  type FanSite,
  type FileKind,
  filesOf,
  type KeptGif,
  keptName,
} from "../src/fancharts";
import { type PlayedChart, type ReplayInfo, statusOf } from "../src/plays";
import { topics } from "../src/topics";
import { cached, DAY, whenChanged } from "./cache";
import { db, lock, type Tx, taking } from "./db";
import { FAN_DIR } from "./files";
import { boardOf, CHAPTERS, chapterIndex } from "./game";
import { log } from "./log";
import { ffmpeg } from "./media";
import { likeEscape } from "./page";
import { files, manifest, paths } from "./pez";
import { clean, fold, NAME } from "./players";
import { rankedMods, updatePoints } from "./points";
import { announce } from "./queue";
import { byTiming, listed, listedFor, PASSED, sharper, told } from "./replays";
import {
  activity,
  fan_bests,
  fan_charts,
  fan_modded,
  fan_replays,
  fanText,
  players,
} from "./schema";

// fan charts (PhiZone, Phira) rank on leaderboards of their own. the site knows one from the first replay naming
// it: the worker gets its file from its site, converts it like the game does (coo) and keeps the .phc here to
// judge replays on, with what the site's player shows a replay of it with (see `keep`)
mkdirSync(FAN_DIR, { recursive: true });
export const fanPath = (hash: string) => `${FAN_DIR}/${hash}.phc`;
const fanDir = (hash: string) => `${FAN_DIR}/${hash}`;

const CAP = 64 << 20;
const HASH = /^[0-9a-f]{128}$/;

type Piece = () => Promise<Uint8Array | undefined>;

// what a site has of a chart besides its file: its song, its picture and a file the chart names. a song or picture
// given as a path is one of our own already as the site serves it (data/chapters)
interface Media {
  song: Piece | string;
  cover: Piece | string;
  file: (name: string) => ReturnType<Piece>;
}

// what a site says of a chart: its text, its file, and how the file becomes a .phc
interface Listed extends Omit<FanChart, "board" | "site" | "chart" | "worth"> {
  file: () => Promise<Uint8Array>;
  convert: (file: Uint8Array) => Uint8Array;
  media: (file: Uint8Array) => Media;
}

interface PhiZoneChart {
  file: string;
  format: number;
  levelType: number;
  difficulty: number;
  authorName: string | null;
  song: {
    title: string | null;
    authorName: string | null;
    illustration: string | null;
    file: string | null;
  };
}

interface PhiraChart {
  file: string;
  name: string;
  level: string;
  difficulty: number;
  composer: string;
  charter: string;
  illustration: string;
  reviewed: boolean;
}

// a site's answer about one chart, nothing when it has none. an answer it couldn't give throws
async function asked<T>(url: string): Promise<T | undefined> {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return (await response.json()) as T;
}

// PhiZone writes its users [PZUser:<id>:<name>:PZRT] in an author's name
const names = (author: string | null) =>
  (author ?? "").replace(/\[PZUser[a-z]*:\d+:(.*?):PZRT\]/gi, "$1") || "Unknown";

const PHIZONE = ["res.phizone.cn"];
const PHIRA = ["phira.5wyxi.com", "phira-cdn.5wyxi.com"];

const SITES: Record<FanSite, { id: RegExp; listed(id: string): Promise<Listed | undefined> }> = {
  phizone: {
    id: /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/,
    async listed(id) {
      const api = `https://api.phi.zone/charts/${id}`;
      const c = (await asked<{ data: PhiZoneChart }>(api))?.data;
      const got = async (url?: string | null) => (url ? download(url, PHIZONE) : undefined);
      return (
        c && {
          file: () => download(c.file, PHIZONE),
          title: c.song.title || "Unknown",
          composer: names(c.song.authorName),
          charter: names(c.authorName),
          level: FAN_LEVELS[c.levelType] ?? "SP",
          difficulty: c.difficulty,
          cover: c.song.illustration ?? "",
          // 1 is PEC, else the file tells
          convert: (file) => convertFan(file, { pec: c.format === 1 }).phc,
          media: () => ({
            song: () => got(c.song.file),
            cover: () => got(c.song.illustration),
            // PhiZone lists the files of a chart apart from it
            async file(name) {
              const assets = await asked<{ data: { name: string; file: string }[] }>(
                `${api}/assets?PerPage=200`,
              );
              return got(assets?.data.find((asset) => asset.name === name)?.file);
            },
          }),
        }
      );
    },
  },
  phira: {
    id: /^\d{1,12}$/,
    async listed(id) {
      const c = await asked<PhiraChart>(`https://phira.5wyxi.com/chart/${id}`);
      // Phira serves unreviewed uploads by id too, the game lists only reviewed ones
      if (!c?.reviewed) return undefined;
      // a level is free text there ("IN Lv.15"): one the game doesn't have is SP, as in the game
      const level = c.level.match(/^[a-z]+/i)?.[0].toUpperCase() ?? "";
      return {
        file: () => download(c.file, PHIRA),
        title: c.name || "Unknown",
        composer: c.composer || "Unknown",
        charter: c.charter || "Unknown",
        level: FAN_LEVELS.includes(level) ? level : "SP",
        difficulty: c.difficulty,
        cover: c.illustration,
        // the file is a .pez: its manifest names the chart, and may shift its offset
        convert(pez) {
          const info = manifest(pez);
          const file = (name: string) => files(pez, [name], CAP)[name];
          const held = paths(pez);
          if (!held.has(info.chart)) throw new Error("its .pez has no chart");
          const source = file(info.chart);
          if (!source) throw new Error("its chart is too large");
          if (!held.has(info.music)) throw new Error("its .pez has no song");
          if (!held.has(info.illustration)) throw new Error("its .pez has no picture");
          const extra = file("extra.json");
          return convertFan(source, {
            info,
            offset: Number(info.offset) || 0,
            // as Phira reads it: a BOM makes it invalid
            extra: extra && new TextDecoder("utf-8", { ignoreBOM: true }).decode(extra),
            file,
            has: (name) => held.has(name),
          }).phc;
        },
        media(pez) {
          const info = manifest(pez);
          const one = async (name: string) => files(pez, [name], CAP)[name];
          return {
            song: () => one(info.music),
            cover: () => one(info.illustration),
            file: one,
          };
        },
      };
    },
  },
  // a chart of a custom chapter, its id being its path in data/chapters: only files the chapter's index lists are read
  phigrospp: {
    id: /^\w+\/[^\\]+\.phc$/,
    async listed(id) {
      const code = id.slice(0, id.indexOf("/"));
      const path = id.slice(code.length + 1);
      const index = chapterIndex(code);
      const files = index?.files ?? {};
      const dir = `${CHAPTERS}/${code}/`;
      const folder = path.slice(0, path.lastIndexOf("/") + 1);
      for (const song of index?.songs ?? [])
        for (const [level, chart] of Object.entries(song.levels))
          if (chart.chart === path)
            return {
              file: () => Bun.file(dir + path).bytes(),
              title: song.title,
              composer: song.artist,
              charter: chart.charter,
              level,
              difficulty: chart.difficulty ?? 0,
              cover: `${chapterFolder(id)}thumb.avif`,
              convert: (file) => file,
              media: () => ({
                song: dir + song.music,
                cover: dir + song.cover,
                file: async (name) =>
                  files[folder + name] ? Bun.file(dir + folder + name).bytes() : undefined,
              }),
            };
      return undefined;
    },
  },
  // a chart the game sent (`addFile`): there's no site to have it from
  file: { id: HASH, listed: async () => undefined },
};

export const isFan = ({ site, chart, hash }: Pick<ReplayHeader, "site" | "chart" | "hash">) =>
  site in SITES && SITES[site as FanSite].id.test(chart) && HASH.test(hash);

// why a chart can't be had, which no retry changes
class Refused extends Error {}

// a file of a site, from the hosts it may be on only (redirects are followed by hand) and no larger than CAP
async function download(url: string, hosts: string[]) {
  for (let hops = 0; hops < 3; hops++) {
    const { protocol, host } = new URL(url);
    if (protocol !== "https:" || !hosts.includes(host))
      throw new Refused("Its file is on another host");
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(120_000) });
    const next = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && next) {
      url = new URL(next, url).href;
      continue;
    }
    if (response.status === 404) throw new Refused("Its site no longer has its file");
    if (!response.ok || !response.body) throw new Error(`${host} answered ${response.status}`);
    const parts: Uint8Array[] = [];
    let size = 0;
    for (const reader = response.body.getReader(); ; ) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(parts);
      size += value.length;
      if (size > CAP) {
        await reader.cancel();
        throw new Refused("Its file is too large");
      }
      parts.push(value);
    }
  }
  throw new Refused("Its file is behind too many redirects");
}

// what ffmpeg reads a file as, told by its first bytes: naming it stops ffmpeg from guessing (see server/media.ts)
const FORMATS = {
  audio: [
    [/^OggS/, "ogg"],
    [/^fLaC/, "flac"],
    [/^RIFF....WAVE/s, "wav"],
    [/^....ftyp/s, "mov"],
    [/^(?:ID3|\xff[\xe0-\xff])/, "mp3"],
  ],
  image: [
    [/^\x89PNG/, "png_pipe"],
    [/^\xff\xd8/, "jpeg_pipe"],
    [/^RIFF....WEBP/s, "webp_pipe"],
    [/^GIF8/, "gif"],
  ],
  video: [
    [/^....ftyp/s, "mov"],
    [/^.E\xdf\xa3/s, "matroska"],
  ],
} as const;

// a GIF's frames are laid on one image of this many pixels at most, made smaller when they don't fit. ffmpeg makes
// a GIF's own canvas for each frame, so one larger is refused
const SHEET = 4096 * 4096;
const FRAMES = 4096;
// a shader is text the viewers' GPUs run, never the server: kept only as UTF-8 this large at most
const SHADER = 64 << 10;
// at most this many files of each kind are kept of a chart, the quick ones first, and none once it took this long
const MOST: Record<FileKind, number> = {
  textures: 256,
  shaders: 32,
  sounds: 64,
  gifs: 16,
  videos: 4,
};
const KEEPING = 10 * 60_000;

// a GIF's size and how long each frame shows in ms (Phira keeps a delay of 0), read from its blocks
function gifOf(gif: Uint8Array) {
  const u16 = (at: number) => gif[at]! | (gif[at + 1]! << 8);
  const table = (packed: number) => (packed & 0x80 ? 3 << ((packed & 7) + 1) : 0);
  // past sub-blocks, each its length then its bytes, up to an empty one
  const skip = () => {
    while (gif[at]) at += gif[at]! + 1;
    at++;
  };
  const delays: number[] = [];
  let delay = 0;
  let at = 13 + table(gif[10]!);
  while (at < gif.length && delays.length <= FRAMES)
    if (gif[at] === 0x21) {
      // a graphic control extension gives the delay of the image after it, in hundredths of a second
      if (gif[at + 1] === 0xf9) delay = u16(at + 4) * 10;
      at += 2;
      skip();
    } else if (gif[at] === 0x2c) {
      delays.push(delay);
      delay = 0;
      at += 11 + table(gif[at + 9]!);
      skip();
    } else break;
  const [width, height] = [u16(6), u16(8)];
  if (!delays.length || delays.length > FRAMES || !width || !height) throw new Error("Not a GIF");
  if (width * height > SHEET) throw new Error("Too large a GIF");
  return { width, height, delays };
}

type Make = (data: Uint8Array, kept: string) => Promise<unknown>;

// what the site's player shows a replay of the chart with, in the chart's folder: its song as Opus (song.webm), its
// picture (cover.jpg) and the files the chart names (`keptName`). each is made again by ffmpeg, so nothing of a file
// as its site has it is served, but a shader, checked to be text. one that can't be made is only missing. our own
// song and picture are hard links, kept when their chapter changes. the folder is made apart and moved in whole:
// one there is complete, one a crash cut is made again by `keepFans`
async function keep(hash: string, chart: RawChart, from: Media) {
  const dir = fanDir(hash);
  if (existsSync(dir)) return;
  const part = `${dir}.part`;
  rmSync(part, { recursive: true, force: true });
  mkdirSync(part);
  const source = `${part}/source`;
  const remake =
    (kind: keyof typeof FORMATS, ...output: string[]): Make =>
    async (data, kept) => {
      const head = Buffer.from(data.subarray(0, 12)).toString("latin1");
      const format = FORMATS[kind].find(([magic]) => magic.test(head))?.[1];
      if (!format) throw new Error("Not a file ffmpeg is given");
      if (format === "gif") gifOf(data);
      await Bun.write(source, data);
      await ffmpeg(format, source, ...output, `${part}/${kept}`);
    };
  const makes: Record<FileKind, Make> = {
    // a line is as large as its image: never scaled. a GIF's is its first frame
    textures: remake("image", "-frames:v", "1"),
    // all frames on one image, about as wide as high, their size and delays beside
    async gifs(data, kept) {
      const gif = gifOf(data);
      const count = gif.delays.length;
      const fit = Math.min(1, Math.sqrt(SHEET / (count * gif.width * gif.height)));
      const [w, h] = [
        Math.max(1, Math.floor(gif.width * fit)),
        Math.max(1, Math.floor(gif.height * fit)),
      ];
      const columns = Math.min(count, Math.max(1, Math.round(Math.sqrt((count * h) / w))));
      const tile = `scale=${w}:${h},tile=${columns}x${Math.ceil(count / columns)}`;
      await remake("image", "-vf", tile, "-frames:v", "1")(data, `${kept}.png`);
      await Bun.write(
        `${part}/${kept}.json`,
        JSON.stringify({ ...gif, columns } satisfies KeptGif),
      );
    },
    // 30 seconds at most
    sounds: remake("audio", "-map", "0:a:0", "-c:a", "libopus", "-b:a", "96k", "-t", "30"),
    // H.264 any browser plays, without sound: 720p, 30 fps, 15 minutes and 64 MiB at most, a keyframe every half
    // second so the player seeks it quickly
    videos: remake(
      "video",
      "-map",
      "0:v:0",
      "-an",
      "-t",
      "900",
      "-fpsmax",
      "30",
      "-vf",
      "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
      "-c:v",
      "libx264",
      "-g",
      "15",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "28",
      "-maxrate",
      "2M",
      "-bufsize",
      "4M",
      "-movflags",
      "+faststart",
      "-fs",
      "64M",
    ),
    async shaders(data, kept) {
      if (data.length > SHADER) throw new Error("Too large a shader");
      await Bun.write(`${part}/${kept}`, new TextDecoder("utf-8", { fatal: true }).decode(data));
    },
  };
  const named = filesOf(chart);
  const pieces: [Piece | string, string, Make][] = [
    // 15 minutes at most
    [
      from.song,
      "song.webm",
      remake("audio", "-map", "0:a:0", "-c:a", "libopus", "-b:a", "128k", "-t", "900"),
    ],
    [
      from.cover,
      "cover.jpg",
      remake("image", "-frames:v", "1", "-vf", "scale='min(1280,iw)':-2", "-q:v", "4"),
    ],
    ...(Object.keys(MOST) as FileKind[]).flatMap((kind) =>
      named[kind]
        .slice(0, MOST[kind])
        .map((name, place): [Piece, string, Make] => [
          () => from.file(name),
          keptName(kind, place),
          makes[kind],
        ]),
    ),
  ];
  const until = Date.now() + KEEPING;
  for (const [get, kept, make] of pieces) {
    try {
      if (Date.now() > until) throw new Error("Its files took too long");
      if (typeof get === "string") {
        linkSync(get, `${part}/${kept}`);
        continue;
      }
      const data = await get();
      if (!data) throw new Error("Its site has no such file");
      await make(data, kept);
    } catch (error) {
      log.warn("fan.unkept", { hash, name: kept, error });
    }
  }
  rmSync(source, { force: true });
  renameSync(part, dir);
}

// charts are kept one at a time and apart from judging, which only needs the .phc: until its folder is there, the
// site's player goes without its files
let keeping = Promise.resolve();
const keepLater = (hash: string, chart: RawChart, from: Media) =>
  (keeping = keeping
    .then(() => keep(hash, chart, from))
    .catch((error) => log.warn("fan.unkept", { hash, error })));

// a chart's file from its site, checked to be the one named, and converted
async function fetched(site: FanSite, id: string, hash: string) {
  const listed = await SITES[site].listed(id);
  if (!listed) throw new Refused("Its site has no such chart");
  const file = await listed.file();
  if (createHash("sha512").update(file).digest("hex") !== hash)
    throw new Refused("Its site has another version of this chart");
  const { file: _, convert, media, ...text } = listed;
  try {
    const phc = convert(file);
    return { phc, chart: decodePhc(phc), text, media: media(file) };
  } catch (error) {
    throw new Refused(`Its file can't be converted: ${(error as Error).message}`);
  }
}

// the hardest official chart's constant: past it the difficulty was never fitted
const HARDEST = 18;

// what a chart is worth: the constant its chapter gives it, else its computed difficulty up to HARDEST. Nostalgia's
// charts are worth nothing, the game still has their songs
const worthOf = (site: FanSite, id: string, difficulty: number, phc: Uint8Array) =>
  site === "phigrospp" && id.startsWith("Nostalgia/")
    ? 0
    : (site === "phigrospp" && difficulty) || Math.min(HARDEST, difficultyOf(phc));

async function have(site: FanSite, id: string, hash: string) {
  const [known] = await db
    .select({ board: fan_charts.board })
    .from(fan_charts)
    .where(eq(fan_charts.hash, hash));
  if (known && existsSync(fanPath(hash))) return known.board;
  const { phc, chart, text, media } = await fetched(site, id, hash);
  const board = boardOf(chart);
  await Bun.write(fanPath(hash), phc);
  await db
    .insert(fan_charts)
    .values({
      ...text,
      hash,
      board,
      site,
      chart: id,
      worth: worthOf(site, id, text.difficulty, phc),
      fold: fold(`${text.title} ${text.composer} ${text.charter}`),
      // a hidden board stays hidden whatever file of it comes next
      hidden: sql`exists (select 1 from ${fan_charts} where ${fan_charts.board} = ${board} and ${fan_charts.hidden})`,
      created: Date.now(),
    })
    .onConflictDoNothing();
  void keepLater(hash, chart, media);
  return board;
}

// worth is set when a chart is first had: those a migration cleared get theirs again, a custom chapter's follow its index
export async function reworth() {
  const rows = await db
    .select()
    .from(fan_charts)
    .where(or(isNull(fan_charts.worth), eq(fan_charts.site, "phigrospp")));
  for (const { hash, site, chart, difficulty: had, worth: was } of rows) {
    if (!existsSync(fanPath(hash))) continue;
    const difficulty =
      site === "phigrospp" ? ((await SITES.phigrospp.listed(chart))?.difficulty ?? had) : had;
    const worth = worthOf(site, chart, difficulty, readFileSync(fanPath(hash)));
    if (worth !== was || difficulty !== had)
      await db.update(fan_charts).set({ worth, difficulty }).where(eq(fan_charts.hash, hash));
  }
}

// a file's board is its notes' as a site's, apart from those: a player's upload never ranks among a site's plays
const fileBoard = (chart: RawChart) =>
  createHash("sha256")
    .update(`file ${boardOf(chart)}`)
    .digest("hex")
    .slice(0, 32);

const FILE_CAP = 2 << 20;

// the chart of a `boards` chapter, sent by the game before its first replay. hidden until an admin shows its
// board, as its text is the sender's
export async function addFile(
  hash: string,
  text: { title: string; composer: string; charter: string; level: string; difficulty: number },
  file: Uint8Array,
) {
  if (!HASH.test(hash) || createHash("sha512").update(file).digest("hex") !== hash)
    throw HTTPError.status(400, "Not this file");
  if (file.length > FILE_CAP) throw HTTPError.status(413, "Chart too large");
  if ((await fanTitle(hash)) !== undefined) return;
  if ((await db.$count(fan_charts, unplayedFile)) >= WAITING.all)
    throw HTTPError.status(503, "Too many new charts wait");
  let chart: RawChart;
  try {
    chart = decodePhc(file);
  } catch {
    throw HTTPError.status(400, "Not a chart");
  }
  const board = fileBoard(chart);
  const named = (value: string) => clean(value, 128) || "Unknown";
  const title = named(text.title);
  const composer = named(text.composer);
  const charter = named(text.charter);
  await Bun.write(fanPath(hash), file);
  await db
    .insert(fan_charts)
    .values({
      hash,
      board,
      site: "file",
      chart: hash,
      title,
      composer,
      charter,
      level: FAN_LEVELS.includes(text.level) ? text.level : "SP",
      difficulty: Math.min(Math.max(text.difficulty, 0), 99),
      worth: worthOf("file", hash, 0, file),
      cover: "",
      fold: fold(`${title} ${composer} ${charter}`),
      // a board shown stays shown whatever file of it comes next
      hidden: sql`coalesce((select bool_or(${fan_charts.hidden}) from ${fan_charts} where ${fan_charts.board} = ${board}), true)`,
      created: Date.now(),
    })
    .onConflictDoNothing();
}

// a file no replay named within a day is forgotten
export async function dropUnplayed() {
  const dropped = await db
    .delete(fan_charts)
    .where(and(unplayedFile, lt(fan_charts.created, Date.now() - DAY)))
    .returning({ hash: fan_charts.hash });
  for (const { hash } of dropped) rmSync(fanPath(hash), { force: true });
}

const having = new Map<string, Promise<string>>();

// the board of the chart a replay names, had from its site the first time, once however many replays ask at once.
// `refused` says why it can't be, an error that its site couldn't be reached
export async function fanChart(named: Pick<ReplayHeader, "site" | "chart" | "hash">) {
  const { site, chart, hash } = named;
  if (!isFan(named)) return { refused: "Not a chart of a site phigros.tools knows" };
  let had = having.get(hash);
  if (!had) {
    had = have(site as FanSite, chart, hash).finally(() => having.delete(hash));
    having.set(hash, had);
  }
  try {
    return { board: await had };
  } catch (error) {
    if (error instanceof Refused) return { refused: error.message };
    throw error;
  }
}

// the charts without their files (judged before the site kept them, or a restart cut their keeping), had from their
// sites again. one its site has another version of since gets an empty folder, not to ask again
export async function keepFans() {
  const charts = await db
    .select({ site: fan_charts.site, chart: fan_charts.chart, hash: fan_charts.hash })
    .from(fan_charts)
    .where(ne(fan_charts.site, "file"));
  for (const { site, chart, hash } of charts)
    if (!existsSync(fanDir(hash)))
      await fetched(site as FanSite, chart, hash).then(
        (had) => keepLater(hash, had.chart, had.media),
        (error) => {
          log.warn("fan.unkept", { hash, error });
          if (error instanceof Refused) mkdirSync(fanDir(hash), { recursive: true });
        },
      );
}

export async function fanTitle(hash: string) {
  const [row] = await db
    .select({ title: fan_charts.title })
    .from(fan_charts)
    .where(eq(fan_charts.hash, hash));
  return row?.title;
}

export async function fanPlayedBy(play: string) {
  const [row] = await db
    .select({ sha256: fan_replays.sha256, key: fan_replays.key })
    .from(fan_replays)
    .where(eq(fan_replays.play, play));
  return row;
}

// what `activity.song` starts with for a fan chart, its board after
export const FAN = "fan:";

const WAITING = { mine: 5, all: 200 };
const unplayedFile = and(
  eq(fan_charts.site, "file"),
  notExists(db.select().from(fan_replays).where(eq(fan_replays.hash, fan_charts.hash))),
);

// what a fan chart's replay's page shows, nothing for one of a hidden board
export async function fanReplayInfo(sha256: string): Promise<ReplayInfo | undefined> {
  const [row] = await db
    .select({ replay: fan_replays, chart: fanText, player: NAME })
    .from(fan_replays)
    .innerJoin(fan_charts, eq(fan_charts.hash, fan_replays.hash))
    .innerJoin(players, eq(players.key, fan_replays.key))
    .where(and(eq(fan_replays.sha256, sha256), eq(fan_charts.hidden, false)));
  if (!row) return undefined;
  const { header, hash, status, timing, outdated } = row.replay;
  return {
    ...told(header, header.mods),
    player: row.player,
    song: `${row.chart.site}-${row.chart.chart}`,
    level: row.chart.level,
    chart: "",
    status: statusOf(status, outdated) as ReplayInfo["status"],
    timing,
    fan: { ...row.chart, file: hash, kept: existsSync(`${fanDir(hash)}/song.webm`) },
  };
}

// whether too many replays wait for charts the site hasn't seen yet, of this player or of everyone: each makes the
// worker download one
export async function fanBusy(key: Uint8Array) {
  const [waiting] = await db
    .select({
      all: count(),
      mine: sql<number>`(count(*) filter (where ${fan_replays.key} = ${key}))::int`,
    })
    .from(fan_replays)
    .leftJoin(fan_charts, eq(fan_charts.hash, fan_replays.hash))
    .where(and(eq(fan_replays.status, "pending"), sql`${fan_charts.hash} is null`));
  return waiting!.mine >= WAITING.mine || waiting!.all >= WAITING.all;
}

export async function addFanReplay(
  sha256: string,
  play: string,
  key: Uint8Array,
  header: ReplayHeader,
) {
  await db
    .insert(fan_replays)
    .values({
      sha256,
      play,
      key,
      hash: header.hash,
      score: header.score,
      header,
      created: Date.now(),
    })
    .onConflictDoNothing();
}

export const pendingFan = () =>
  db
    .select({ sha256: fan_replays.sha256 })
    .from(fan_replays)
    .where(eq(fan_replays.status, "pending"));

// a verified replay is the player's best on the board when it beats the one they had
export async function countFan(
  tx: Tx,
  { sha256, key }: { sha256: string; key: Uint8Array },
  board: string,
  header: ReplayHeader,
) {
  const best = {
    key,
    board,
    sha256,
    score: header.score,
    accuracy: header.accuracy,
    fc: header.bad + header.miss === 0,
    played: header.date * 1000,
    created: Date.now(),
  };
  const mine = and(eq(fan_bests.key, key), eq(fan_bests.board, board));
  const [was] = await tx.select({ score: fan_bests.score }).from(fan_bests).where(mine);
  if (header.score > (was?.score ?? -1)) {
    const [above] = await tx
      .select({ n: count() })
      .from(fan_bests)
      .innerJoin(players, eq(players.key, fan_bests.key))
      .where(and(eq(fan_bests.board, board), gt(fan_bests.score, header.score), listed));
    await tx.insert(activity).values({
      key,
      song: FAN + board,
      level: header.difficulty,
      score: header.score,
      rank: above!.n + 1,
      at: Date.now(),
    });
  }
  await tx
    .insert(fan_bests)
    .values(best)
    .onConflictDoUpdate({
      target: [fan_bests.key, fan_bests.board],
      set: taking(fan_bests, "score", "accuracy", "fc", "played", "created", "sha256"),
      setWhere: sql`excluded.score > ${fan_bests.score} or ${sharper(fan_bests, fan_replays)}`,
    });
  // the listed players whose best on the board the play passed, as `passedBy` for a chart of the game
  return tx
    .select({ key: fan_bests.key, score: fan_bests.score })
    .from(fan_bests)
    .innerJoin(players, eq(players.key, fan_bests.key))
    .where(
      and(
        eq(fan_bests.board, board),
        gt(fan_bests.score, was?.score ?? -1),
        lt(fan_bests.score, header.score),
        listed,
      ),
    )
    .orderBy(desc(fan_bests.score))
    .limit(PASSED);
}

// a verified replay with modifiers it ranks with is the player's best on the board with them when its total beats the
// one they had. `factor` is what the modifiers make of the chart's worth
export async function countFanModded(
  tx: Tx,
  { sha256, key }: { sha256: string; key: Uint8Array },
  board: string,
  header: ReplayHeader,
  factor: number,
) {
  const mods = rankedMods(header.mods);
  await tx
    .insert(fan_modded)
    .values({
      key,
      board,
      sha256,
      mods,
      factor,
      score: totalOf(header.score, mods),
      accuracy: header.accuracy,
      fc: header.bad + header.miss === 0,
      played: header.date * 1000,
      created: Date.now(),
    })
    .onConflictDoUpdate({
      target: [fan_modded.key, fan_modded.board, fan_modded.mods],
      set: taking(fan_modded, "score", "accuracy", "fc", "played", "created", "sha256", "factor"),
      setWhere: sql`excluded.score > ${fan_modded.score} or ${sharper(fan_modded, fan_replays)}`,
    });
}

// a player's verified plays of fan charts, the last sent first
export async function fanRecent(key: Uint8Array, limit: number): Promise<PlayedChart[]> {
  const rows = await db
    .select({ replay: fan_replays, chart: fanText })
    .from(fan_replays)
    .innerJoin(fan_charts, eq(fan_charts.hash, fan_replays.hash))
    .where(
      and(
        eq(fan_replays.key, key),
        eq(fan_replays.status, "verified"),
        eq(fan_charts.hidden, false),
      ),
    )
    .orderBy(desc(fan_replays.created))
    .limit(limit);
  return rows.map(({ replay: { sha256, header, timing }, chart }) => {
    const { score, mods, total, accuracy, fc, date } = told(header, header.mods);
    return {
      song: `${chart.site}-${chart.chart}`,
      level: chart.level,
      score,
      mods,
      total,
      accuracy,
      timing,
      fc,
      date,
      replay: sha256,
      fan: chart,
    };
  });
}

// the charts of some boards as their leaderboards show them, none for a hidden board
export async function fanShown(boards: string[]) {
  const rows = boards.length
    ? await db
        .selectDistinctOn([fan_charts.board], fanText)
        .from(fan_charts)
        .where(and(inArray(fan_charts.board, boards), eq(fan_charts.hidden, false)))
        .orderBy(fan_charts.board, fan_charts.created)
    : [];
  return new Map(rows.map((chart) => [chart.board, chart]));
}

// the plays of a board, asked by its id or by the sha512 of a file on it (the game knows only that), with
// modifiers or without. `fan_modded` is typed as `fan_bests` here, the queries only use columns both tables have
export const fanPlays = cached(
  async (
    id: string,
    limit: number,
    offset: number,
    modded: boolean,
    seer: string,
  ): Promise<FanPlays> => {
    const byFile = HASH.test(id);
    const [found] = await db
      .select({ ...fanText, file: fan_charts.hash, hidden: fan_charts.hidden })
      .from(fan_charts)
      .where(
        and(
          eq(byFile ? fan_charts.hash : fan_charts.board, id),
          // a file's board is hidden until an admin shows it, the game still reads its plays by its file. its texts are
          // a mod's, which could send what it isn't allowed to with them
          byFile
            ? or(eq(fan_charts.hidden, false), eq(fan_charts.site, "file"))
            : eq(fan_charts.hidden, false),
        ),
      )
      .orderBy(fan_charts.created)
      .limit(1);
    if (!found) return { count: 0, plays: [] };
    const { hidden, ...chart } = found;
    const b = (modded ? fan_modded : fan_bests) as typeof fan_bests;
    const on = and(eq(b.board, chart.board), listedFor(seer));
    const [rows, [total]] = await Promise.all([
      db
        .select({
          sha256: b.sha256,
          score: fan_replays.score,
          total: b.score,
          mods: modded ? fan_modded.mods : sql<number>`0`,
          accuracy: b.accuracy,
          fc: b.fc,
          played: b.played,
          timing: fan_replays.timing,
          outdated: fan_replays.outdated,
          file: fan_replays.hash,
          player: NAME,
        })
        .from(b)
        .innerJoin(fan_replays, eq(fan_replays.sha256, b.sha256))
        .innerJoin(players, eq(players.key, b.key))
        .where(on)
        .orderBy(desc(b.score), byTiming(fan_replays.timing), b.played, b.created)
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(b).innerJoin(players, eq(players.key, b.key)).where(on),
    ]);
    const plays = rows.map(({ sha256, played, outdated, ...row }, index) => ({
      ...row,
      id: sha256,
      replay: sha256,
      rank: offset + index + 1,
      status: statusOf("verified", outdated),
      date: played,
    }));
    return { chart: hidden ? undefined : chart, count: total!.count, plays };
  },
  { ttl: 60_000, always: true },
);

// the boards of fan charts with plays, the most played or the hardest first, each shown as the first file of it the
// site saw. those of custom chapters are on their songs' pages
export const fanCharts = cached(
  async (search: string, limit: number, offset: number, hardest: boolean): Promise<FanCharts> => {
    const counts = db
      .select({ board: fan_bests.board, players: count().as("players") })
      .from(fan_bests)
      .innerJoin(players, eq(players.key, fan_bests.key))
      .where(listed)
      .groupBy(fan_bests.board)
      .as("counts");
    const first = db
      .selectDistinctOn([fan_charts.board], { ...fanText, fold: fan_charts.fold })
      .from(fan_charts)
      .where(and(eq(fan_charts.hidden, false), ne(fan_charts.site, "phigrospp")))
      .orderBy(fan_charts.board, fan_charts.created)
      .as("first");
    const matching = like(first.fold, `%${likeEscape(fold(search.trim()))}%`);
    const boards = () => db.select().from(first).innerJoin(counts, eq(counts.board, first.board));
    const [rows, total] = await Promise.all([
      boards()
        .where(matching)
        .orderBy(hardest ? sql`${first.worth} desc nulls last` : desc(counts.players), first.title)
        .limit(limit)
        .offset(offset),
      db.$count(boards().where(matching).as("matching")),
    ]);
    return {
      count: total,
      charts: rows.map(({ first: { fold: _, ...chart }, counts: { players } }) => ({
        ...chart,
        players,
      })),
    };
  },
  { ttl: 60_000, always: true },
);

// the worker says a board changed (`fan:<board>`), a player's name or listing changes every one
function changed() {
  fanPlays.clear();
  fanCharts.clear();
  fanServed.clear();
}
whenChanged("fan:", changed);
whenChanged("ranking", changed);

// every board for the admins, the hidden ones too
export const fanBoards = () =>
  db
    .selectDistinctOn([fan_charts.board], { ...fanText, hidden: fan_charts.hidden })
    .from(fan_charts)
    .orderBy(fan_charts.board, fan_charts.created);

/** hides or shows every file of a board */
export async function hideFan(board: string, hidden: boolean) {
  await db.update(fan_charts).set({ hidden }).where(eq(fan_charts.board, board));
  for (const { key } of await db
    .select({ key: fan_bests.key })
    .from(fan_bests)
    .where(eq(fan_bests.board, board))
    .union(db.select({ key: fan_modded.key }).from(fan_modded).where(eq(fan_modded.board, board))))
    await db.transaction(async (tx) => {
      await lock(tx, key);
      await updatePoints(tx, key);
    });
  changed();
  void announce(topics.ranking);
}

// whether /fan/ serves a file's chart and what its player shows: never a hidden board's, nor a file a player sent
export const fanServed = cached(
  async (hash: string) => {
    const [row] = await db
      .select({ site: fan_charts.site, hidden: fan_charts.hidden })
      .from(fan_charts)
      .where(eq(fan_charts.hash, hash));
    return !!row && !row.hidden && row.site !== "file";
  },
  { ttl: 60_000 },
);

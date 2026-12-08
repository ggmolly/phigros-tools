import { createHash } from "node:crypto";
import { existsSync, linkSync, mkdirSync, rmSync } from "node:fs";
import { and, count, desc, eq, gt, inArray, like, lt, ne, sql } from "drizzle-orm";
import { chapterFolder } from "../src/catalog";
import { official } from "../src/fan/chart";
import { g9 } from "../src/fan/rpe";
import {
  FAN_LEVELS,
  type FanChart,
  type FanCharts,
  type FanPlays,
  type FanSite,
  texturesOf,
} from "../src/fancharts";
import type { ReplayHeader } from "../src/pigeon";
import type { RawChart } from "../src/player/chart";
import { decodePhc, encodePhc } from "../src/player/phc";
import type { PlayedChart, ReplayInfo } from "../src/plays";
import { cached, whenChanged } from "./cache";
import { db, type Tx, taking } from "./db";
import { boardOf, CHAPTERS, chapterIndex } from "./game";
import { log } from "./log";
import { ffmpeg } from "./media";
import { files, manifest } from "./pez";
import { fold, NAME } from "./players";
import { byTiming, PASSED, sharper, told } from "./replays";
import { activity, fan_bests, fan_charts, fan_replays, players } from "./schema";

// fan charts (PhiZone, Phira) rank on leaderboards of their own. the site knows one from the first replay naming
// it: the worker gets its file from its site, converts it like the game did (src/fan/) and keeps the .phc here to
// judge replays on, with what the site's player shows a replay of it with (see `keep`)
export const FAN_DIR = "./data/fancharts";
mkdirSync(FAN_DIR, { recursive: true });
export const fanPath = (hash: string) => `${FAN_DIR}/${hash}.phc`;
const fanDir = (hash: string) => `${FAN_DIR}/${hash}`;

const CAP = 64 << 20;
const HASH = /^[0-9a-f]{128}$/;

type Piece = () => Promise<Uint8Array | undefined>;

// what a site has of a chart besides its file: its song, its picture and an image its lines show, by its name. a song
// or picture given as a path is one of our own already as the site serves it (data/chapters)
interface Media {
  song: Piece | string;
  cover: Piece | string;
  texture: (name: string) => ReturnType<Piece>;
}

// what a site says of a chart: its text, its file, and how the file becomes a chart
interface Listed extends Omit<FanChart, "board" | "site" | "chart"> {
  file: () => Promise<Uint8Array>;
  convert: (file: Uint8Array) => RawChart;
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
          convert: (file) => official(file, c.format === 1 || undefined),
          media: () => ({
            song: () => got(c.song.file),
            cover: () => got(c.song.illustration),
            // PhiZone lists the images of a chart apart from its file
            async texture(name) {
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
      // a level is free text there ("IN Lv.15"): one the game doesn't have is SP, as in the game
      const level = c?.level.match(/^[a-z]+/i)?.[0].toUpperCase() ?? "";
      return (
        c && {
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
            const chart = official(files(pez, [info.chart], CAP)[info.chart]!);
            const offset = Number(info.offset) || 0;
            if (offset) chart.offset = g9(chart.offset + offset);
            return chart;
          },
          media(pez) {
            const info = manifest(pez);
            const one = async (name: string) => files(pez, [name], CAP)[name];
            return {
              song: () => one(info.music),
              cover: () => one(info.illustration),
              texture: one,
            };
          },
        }
      );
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
              convert: decodePhc,
              media: () => ({
                song: dir + song.music,
                cover: dir + song.cover,
                texture: async (name) =>
                  files[folder + name] ? Bun.file(dir + folder + name).bytes() : undefined,
              }),
            };
      return undefined;
    },
  },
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
  ],
} as const;

// what the site's player shows a replay of the chart with, in the chart's folder: its song as Opus (song.webm),
// its picture (cover.jpg) and the images its lines show (tex-<place in texturesOf>.png). each is made again by
// ffmpeg, so nothing of a file as its site has it is served, and one that can't be made is only missing. our own
// song and picture are hard links, kept when their chapter changes
async function keep(hash: string, chart: RawChart, from: Media) {
  const dir = fanDir(hash);
  mkdirSync(dir, { recursive: true });
  const source = `${dir}/source`;
  const pieces: [Piece | string, keyof typeof FORMATS, string, ...string[]][] = [
    // 15 minutes at most
    [
      from.song,
      "audio",
      "song.webm",
      "-map",
      "0:a:0",
      "-c:a",
      "libopus",
      "-b:a",
      "128k",
      "-t",
      "900",
    ],
    [
      from.cover,
      "image",
      "cover.jpg",
      "-frames:v",
      "1",
      "-vf",
      "scale='min(1280,iw)':-2",
      "-q:v",
      "4",
    ],
    // a line is as large as its image: never scaled
    ...texturesOf(chart).map((name, place): [Piece, "image", string, ...string[]] => [
      () => from.texture(name),
      "image",
      `tex-${place}.png`,
      "-frames:v",
      "1",
    ]),
  ];
  for (const [get, kind, name, ...output] of pieces) {
    try {
      if (typeof get === "string") {
        rmSync(`${dir}/${name}`, { force: true });
        linkSync(get, `${dir}/${name}`);
        continue;
      }
      const data = await get();
      const head = Buffer.from(data?.subarray(0, 12) ?? []).toString("latin1");
      const format = FORMATS[kind].find(([magic]) => magic.test(head))?.[1];
      if (!data || !format) throw new Error("Not a file ffmpeg is given");
      await Bun.write(source, data);
      await ffmpeg(format, source, ...output, `${dir}/${name}`);
    } catch (error) {
      log.warn("fan.unkept", { hash, name, error });
    }
  }
  rmSync(source, { force: true });
}

async function have(site: FanSite, id: string, hash: string) {
  const [known] = await db
    .select({ board: fan_charts.board })
    .from(fan_charts)
    .where(eq(fan_charts.hash, hash));
  const judged = known && existsSync(fanPath(hash));
  if (judged && existsSync(fanDir(hash))) return known.board;
  try {
    const listed = await SITES[site].listed(id);
    if (!listed) throw new Refused("Its site has no such chart");
    const file = await listed.file();
    if (createHash("sha512").update(file).digest("hex") !== hash)
      throw new Refused("Its site has another version of this chart");
    const { file: _, convert, media, ...text } = listed;
    let chart: RawChart;
    try {
      chart = convert(file);
    } catch (error) {
      throw new Refused(`Its file can't be converted: ${(error as Error).message}`);
    }
    const board = boardOf(chart);
    await Bun.write(fanPath(hash), encodePhc(chart));
    await db
      .insert(fan_charts)
      .values({
        ...text,
        hash,
        board,
        site,
        chart: id,
        fold: fold(`${text.title} ${text.composer} ${text.charter}`),
        // a hidden board stays hidden whatever file of it comes next
        hidden: sql`exists (select 1 from ${fan_charts} where ${fan_charts.board} = ${board} and ${fan_charts.hidden})`,
        created: Date.now(),
      })
      .onConflictDoNothing();
    await keep(hash, chart, media(file));
    return board;
  } catch (error) {
    // a chart judged before the site kept these files stays judged when its site has another version since: its
    // empty folder tells not to ask again
    if (!judged) throw error;
    if (error instanceof Refused) mkdirSync(fanDir(hash), { recursive: true });
    return known.board;
  }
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

// the charts judged before the site kept their files, had from their sites again
export async function keepFans() {
  const charts = await db
    .select({ site: fan_charts.site, chart: fan_charts.chart, hash: fan_charts.hash })
    .from(fan_charts);
  for (const chart of charts)
    if (!existsSync(fanDir(chart.hash)))
      await fanChart(chart).catch((error) => log.warn("fan.unkept", { hash: chart.hash, error }));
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
const listed = eq(players.unlisted, false);

// what a fan chart's replay's page shows, nothing for one of a hidden board
export async function fanReplayInfo(sha256: string): Promise<ReplayInfo | undefined> {
  const [row] = await db
    .select({ replay: fan_replays, chart: TEXT, player: NAME })
    .from(fan_replays)
    .innerJoin(fan_charts, eq(fan_charts.hash, fan_replays.hash))
    .innerJoin(players, eq(players.key, fan_replays.key))
    .where(and(eq(fan_replays.sha256, sha256), eq(fan_charts.hidden, false)));
  if (!row) return undefined;
  const { header, hash, status, timing } = row.replay;
  return {
    ...told(header, 0),
    player: row.player,
    song: `${row.chart.site}-${row.chart.chart}`,
    level: row.chart.level,
    chart: "",
    status: status as ReplayInfo["status"],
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

const TEXT = {
  board: fan_charts.board,
  site: fan_charts.site,
  chart: fan_charts.chart,
  title: fan_charts.title,
  composer: fan_charts.composer,
  charter: fan_charts.charter,
  level: fan_charts.level,
  difficulty: fan_charts.difficulty,
  cover: fan_charts.cover,
};

// a player's verified plays of fan charts, the last sent first
export async function fanRecent(key: Uint8Array, limit: number): Promise<PlayedChart[]> {
  const rows = await db
    .select({ replay: fan_replays, chart: TEXT })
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
    const { score, mods, total, accuracy, fc, date } = told(header, 0);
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
        .selectDistinctOn([fan_charts.board], TEXT)
        .from(fan_charts)
        .where(and(inArray(fan_charts.board, boards), eq(fan_charts.hidden, false)))
        .orderBy(fan_charts.board, fan_charts.created)
    : [];
  return new Map(rows.map((chart) => [chart.board, chart]));
}

// the plays of a board, asked by its id or by the sha512 of a file on it (the game knows only that)
export const fanPlays = cached(
  async (id: string, limit: number, offset: number): Promise<FanPlays> => {
    const [chart] = await db
      .select({ ...TEXT, file: fan_charts.hash })
      .from(fan_charts)
      .where(
        and(
          eq(HASH.test(id) ? fan_charts.hash : fan_charts.board, id),
          eq(fan_charts.hidden, false),
        ),
      )
      .orderBy(fan_charts.created)
      .limit(1);
    if (!chart) return { count: 0, plays: [] };
    const on = and(eq(fan_bests.board, chart.board), listed);
    const [rows, [total]] = await Promise.all([
      db
        .select({
          sha256: fan_bests.sha256,
          score: fan_bests.score,
          accuracy: fan_bests.accuracy,
          fc: fan_bests.fc,
          played: fan_bests.played,
          timing: fan_replays.timing,
          file: fan_replays.hash,
          player: NAME,
        })
        .from(fan_bests)
        .innerJoin(fan_replays, eq(fan_replays.sha256, fan_bests.sha256))
        .innerJoin(players, eq(players.key, fan_bests.key))
        .where(on)
        .orderBy(
          desc(fan_bests.score),
          byTiming(fan_replays.timing),
          fan_bests.played,
          fan_bests.created,
        )
        .limit(limit)
        .offset(offset),
      db
        .select({ count: count() })
        .from(fan_bests)
        .innerJoin(players, eq(players.key, fan_bests.key))
        .where(on),
    ]);
    const plays = rows.map(({ sha256, played, ...row }, index) => ({
      ...row,
      id: sha256,
      replay: sha256,
      rank: offset + index + 1,
      mods: 0,
      total: row.score,
      status: "verified" as const,
      date: played,
    }));
    return { chart, count: total!.count, plays };
  },
  { ttl: 60_000, always: true },
);

// the boards of fan charts with plays, the most played first, each shown as the first file of it the site saw. those
// of custom chapters are on their songs' pages
export const fanCharts = cached(
  async (search: string, limit: number, offset: number): Promise<FanCharts> => {
    const counts = db
      .select({ board: fan_bests.board, players: count().as("players") })
      .from(fan_bests)
      .innerJoin(players, eq(players.key, fan_bests.key))
      .where(listed)
      .groupBy(fan_bests.board)
      .as("counts");
    const first = db
      .selectDistinctOn([fan_charts.board], { ...TEXT, fold: fan_charts.fold })
      .from(fan_charts)
      .where(and(eq(fan_charts.hidden, false), ne(fan_charts.site, "phigrospp")))
      .orderBy(fan_charts.board, fan_charts.created)
      .as("first");
    const matching = like(first.fold, `%${fold(search.trim()).replace(/[\\%_]/g, "\\$&")}%`);
    const boards = () => db.select().from(first).innerJoin(counts, eq(counts.board, first.board));
    const [rows, total] = await Promise.all([
      boards()
        .where(matching)
        .orderBy(desc(counts.players), first.title)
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
}
whenChanged("fan:", changed);
whenChanged("ranking", changed);

// every board for the admins, the hidden ones too
export const fanBoards = () =>
  db
    .selectDistinctOn([fan_charts.board], { ...TEXT, hidden: fan_charts.hidden })
    .from(fan_charts)
    .orderBy(fan_charts.board, fan_charts.created);

/** hides or shows every file of a board */
export async function hideFan(board: string, hidden: boolean) {
  await db.update(fan_charts).set({ hidden }).where(eq(fan_charts.board, board));
  changed();
}

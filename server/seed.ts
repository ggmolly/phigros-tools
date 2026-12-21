import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { catalogManifest, catalogSongs } from "../src/catalog";
import {
  decodePhc,
  encodeReplay,
  judge,
  NO_TALLY,
  type RawChart,
  REPLAY_SIGNED,
  type ReplayClocks,
  type ReplayFrame,
  type ReplayHeader,
} from "../src/coo";
import { blankDocument } from "../src/document";
import { game } from "../src/game";
import { LEVELS, type SongRecord } from "../src/modules";
import { pack, seedSigner } from "../src/phigrospp";
import { freeChart, linePose, parseChart } from "../src/player/chart";
import { buildSave } from "../src/save";
import { KEYS, openPref, PREFS, setKey, unlock } from "../src/unlocks";
import { db } from "./db";
import { addFanReplay, fanChart, fanPath } from "./fancharts";
import { GAME_DIR, loadGame } from "./game";
import { setLook, setName } from "./players";
import { addPlays } from "./profiles";
import { queueVerify } from "./queue";
import { importRecords } from "./records";
import { addReplay, REPLAY_DIR } from "./replays";
import { storeSave } from "./saves";
import { fan_charts } from "./schema";

// fills a local database for `bun run seed [players]`. a quarter of the bot replays claim more than their touches
// give, and ggmolly is a maxed save to sign in to with the printed recovery phrase
// `FAN=<site>:<id>:<sha512 of its file>,...` has a third of the players play those fan charts too
loadGame();
const PLAYERS = Number(process.argv[2] ?? 300);
const W = 1920;
const H = 1080;
const FPS = 60;
const DT = Math.fround(1 / FPS);
const random = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]!;
const words = readFileSync("src/words.txt", "utf8").split("\n").filter(Boolean);
const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);

const charts = catalogSongs.flatMap((song) =>
  LEVELS.flatMap((level, i) => {
    const constant = song.constants[i];
    const stats = game().chartStats?.[song.id]?.[i];
    return constant && stats
      ? [{ song: song.id, level, constant, notes: stats.notes, length: stats.lengthSec }]
      : [];
  }),
);
// a fan chart's level may be SP
type Chart = Omit<(typeof charts)[number], "level"> & { level: string };
type Fan = Pick<ReplayHeader, "site" | "chart" | "hash">;

const fans = await Promise.all(
  (process.env.FAN ?? "")
    .split(",")
    .filter(Boolean)
    .map(async (named) => {
      const [site = "", chart = "", hash = ""] = named.split(":");
      const { refused } = await fanChart({ site, chart, hash });
      if (refused) throw new Error(`${named}: ${refused}`);
      const [{ level, difficulty }] = await db
        .select()
        .from(fan_charts)
        .where(eq(fan_charts.hash, hash));
      const as = { song: `${site}-${chart}`, level, constant: difficulty, notes: 0, length: 0 };
      return { from: { site, chart, hash }, as };
    }),
);

function result(chart: Chart, accuracy: number, fc: boolean) {
  const total = chart.notes;
  const broken = fc ? 0 : Math.ceil(random(1, total * (1 - accuracy / 100) + 2));
  const good = Math.max(0, Math.round((total * (1 - accuracy / 100) - broken) / 0.35));
  const perfect = Math.max(0, total - good - broken);
  const miss = Math.ceil(broken / 2);
  const maxcombo = fc ? total : Math.floor(random(0.2, 0.9) * total);
  return {
    perfect,
    good,
    bad: broken - miss,
    miss,
    maxcombo,
    ...scored(total, perfect, good, maxcombo),
  };
}

// the game's ScoreControl formula
function scored(total: number, perfect: number, good: number, maxcombo: number) {
  const accuracy = (perfect + good * 0.65) / total;
  return {
    accuracy: accuracy * 100,
    score: Math.round(accuracy * 900000 + (maxcombo / total) * 100000),
  };
}

const play = (chart: Chart, counts: ReturnType<typeof result>, date: number, mods = 0) =>
  JSON.stringify({
    song: chart.song,
    level: chart.level,
    ...counts,
    duration: chart.length,
    date,
    mods,
  });

// hits `sigma` seconds off on average and misses a `misses` share of the notes
function bot(raw: RawChart, sigma: number, misses: number): ReplayFrame[] {
  const chart = parseChart(raw);
  const { lines, duration } = chart;
  const frames = Math.ceil((duration + 2) * FPS);
  const time = (k: number) => Math.fround(k / FPS - 1);
  const frame = (t: number) => Math.round((t + 1) * FPS);
  // a point along a line at t, in pixels from the bottom left; a world unit is a tenth of the screen's height
  const at = (line: (typeof lines)[number], t: number, along: number, across = 0) => {
    const { x, y, cos, sin } = linePose(line, t);
    return [
      Math.round(x * W + (along * cos - across * sin) * (H / 10)),
      Math.round((1 - y) * H - (along * sin + across * cos) * (H / 10)),
    ] as const;
  };
  const strokes: {
    start: number;
    end: number;
    id: number;
    pos: (k: number) => readonly [number, number];
  }[] = [];
  for (const line of lines)
    for (const note of line.notes) {
      if (Math.random() < misses) continue;
      const hit = frame(note.sec + random(-1, 1) * sigma * 1.7);
      const follow = (k: number) => at(line, time(k), note.x);
      if (note.type === 1)
        strokes.push({ start: hit, end: hit + 3, id: 0, pos: () => follow(hit) });
      else if (note.type === 3)
        strokes.push({ start: hit, end: frame(note.sec + note.holdSec) + 2, id: 0, pos: follow });
      else if (note.type === 2)
        strokes.push({ start: frame(note.sec) - 3, end: frame(note.sec) + 3, id: 0, pos: follow });
      // a flick rests, then swipes across its line fast enough for the game to see one
      else
        strokes.push({
          start: hit - 4,
          end: hit + 4,
          id: 0,
          pos: (k) => at(line, time(k), note.x, Math.max(0, k - hit + 2) * 0.4),
        });
    }
  strokes.sort((a, b) => a.start - b.start);
  // each finger takes the smallest id free, a lifted one's a frame after it went
  const taken: { id: number; free: number }[] = [];
  for (const stroke of strokes) {
    let id = 0;
    while (taken.some((t) => t.id === id && t.free >= stroke.start)) id++;
    stroke.id = id;
    taken.push({ id, free: stroke.end + 1 });
  }
  const list: ReplayFrame[] = [];
  let live: typeof strokes = [];
  let next = 0;
  for (let k = 0; k < frames; k++) {
    while (next < strokes.length && strokes[next]!.start <= k) live.push(strokes[next++]!);
    live = live.filter((s) => s.end >= k);
    const touches = live.map((s) => {
      const [x, y] = s.pos(k);
      const [lx, ly] = s.pos(k - 1);
      const phase = k === s.start ? 0 : k === s.end ? 3 : x !== lx || y !== ly ? 1 : 2;
      return { id: s.id, phase, x, y };
    });
    list.push({ t: time(k), dt: DT, touches });
  }
  freeChart(chart);
  return list;
}

// clocks as a device keeps them, which the worker checks: the system's a little off the delta times, the audio's
// moving in buffers of 512 samples at 48 kHz along it
const BUFFER = 10_667;
function clocksOf(frames: ReplayFrame[]): ReplayClocks[] {
  let mono = 0;
  return frames.map((frame) => {
    mono += Math.round(frame.dt * 1e6 + random(-300, 300));
    return {
      mono,
      dsp: mono - (mono % BUFFER),
      udt: frame.dt,
      scale: 1,
      real: Math.fround(mono / 1e6),
      music: Math.max(0, frame.t),
      focus: true,
    };
  });
}

async function replay(key: Uint8Array, chart: Chart, skill: number, cheat: boolean, fan?: Fan) {
  const file = fan ? fanPath(fan.hash) : `${GAME_DIR}/chart-data/${chart.song}/${chart.level}.phc`;
  const phc = readFileSync(file);
  const raw = decodePhc(phc);
  const gap = Math.max(0, chart.constant - skill);
  const frames = bot(raw, 0.015 + gap * 0.012, gap * 0.02);
  const header: ReplayHeader = {
    version: fan ? 7 : 5,
    id: fan ? chart.song : `${chart.song}.0`,
    difficulty: chart.level,
    width: W,
    height: H,
    date: Math.floor(Date.now() / 1000 - random(0, 30 * 86400)),
    ...NO_TALLY,
    accuracy: 0,
    duration: frames.at(-1)!.t,
    game: catalogManifest.gameVersion,
    phigrospp: "0.3.0-beta.15",
    device: "Seeded",
    os: "Android 14",
    refresh: FPS,
    fps: FPS,
    offset: 0,
    files: "",
    dpi: 400,
    mirror: 0,
    challenge: 0,
    mods: 0,
    seed: 0,
    ...(fan ?? { site: "", chart: "", hash: "" }),
    skin: "",
  };
  // the replay is judged as the worker will read it back
  const judged = judge(phc, encodeReplay(header, frames)).result;
  const { perfect, good, bad, miss, maxcombo } = judged;
  const total = perfect + good + bad + miss;
  const counts = cheat
    ? {
        perfect: perfect + good + bad,
        good: 0,
        bad: 0,
        miss,
        maxcombo: Math.max(maxcombo, total - miss),
        early: 0,
        late: 0,
      }
    : { perfect, good, bad, miss, maxcombo, early: judged.early, late: judged.late };
  const { accuracy, score } = scored(total, counts.perfect, counts.good, counts.maxcombo);
  Object.assign(header, counts, {
    score: cheat ? score : judged.score,
    accuracy: Math.fround(accuracy),
  });
  const data = encodeReplay(header, frames, clocksOf(frames));
  const body = new Uint8Array([...data, ...new Uint8Array(REPLAY_SIGNED)]);
  const sha256 = createHash("sha256").update(body).digest("hex");
  await Bun.write(`${REPLAY_DIR}/${sha256}.pigeon`, body);
  const played = createHash("sha256").update(data).digest("hex");
  if (fan) await addFanReplay(sha256, played, key, header);
  else await addReplay(sha256, played, key, chart.song, header);
  await queueVerify(fan ? `fan:${sha256}` : sha256);
  return play(chart, { ...counts, score: header.score, accuracy }, header.date);
}

let replays = 0;
for (let n = 0; n < PLAYERS; n++) {
  const key = crypto.getRandomValues(new Uint8Array(32));
  const name =
    Math.random() < 0.7
      ? capital(pick(words)) + capital(pick(words))
      : `${pick(words)}${Math.floor(random(1, 999))}`;
  await setName(key, name);
  await setLook(key, {
    intro: "",
    avatar: pick(Object.keys(game().avatars)),
    background: "",
    unlisted: Math.random() < 0.03,
  });
  // the chart constant they play around, most players in the middle
  const skill = 1 + 15.8 * Math.random() ** 0.8;
  const theirs = charts.filter((c) => c.constant <= skill + 1 && Math.random() < 0.6);
  const now = Date.now() / 1000;
  const records = theirs.map((chart) => {
    const gap = chart.constant - skill;
    const accuracy = Math.min(100, Math.max(60, 100 - Math.max(0, gap + 2) * 3 - random(0, 4)));
    const fc = accuracy > 97 && Math.random() < 0.5;
    return { chart, counts: result(chart, accuracy, fc) };
  });
  await importRecords(
    key,
    records
      .map(
        ({ chart, counts: c }) =>
          `${chart.song}.0\t${chart.level}\t${c.score}\t${c.accuracy}\t${+(c.bad + c.miss === 0)}`,
      )
      .join("\n"),
  );
  const plays = records
    .slice(0, 50)
    .map(({ chart, counts }) => play(chart, counts, now - random(0, 60 * 86400)));
  // the hardest charts they play, with their files, get replays
  const hardest = theirs
    .filter((c) => existsSync(`${GAME_DIR}/chart-data/${c.song}/${c.level}.phc`))
    .sort((a, b) => b.constant - a.constant)
    .slice(0, 10);
  for (let r = Math.floor(random(0, 4)); r > 0 && hardest.length; r--) {
    plays.push(await replay(key, pick(hardest), skill, Math.random() < 0.25));
    replays++;
  }
  await addPlays(key, plays.join("\n"));
  for (const fan of fans)
    if (Math.random() < 1 / 3) await replay(key, fan.as, skill, Math.random() < 0.25, fan.from);
}
// every chart phi, every key, every gate open and the top challenge rank, uploaded like the game uploads a save
const phrase = crypto.getRandomValues(new Uint8Array(16));
const me = await seedSigner(phrase);
const { id } = await setName(me.public, "ggmolly");
const maxed = blankDocument();
maxed.songs = catalogSongs.map((song) => ({
  rawSongId: `${song.id}.0`,
  songId: song.id,
  fc: song.constants.reduce<number>((fc, c, level) => (c === null ? fc : fc | (1 << level)), 0),
  levels: song.constants.map((c) =>
    c === null ? null : { score: 1_000_000, accuracy: 100 },
  ) as SongRecord["levels"],
  legacy: null,
}));
KEYS.forEach((names, kind) => {
  for (const name in names) setKey(maxed.gameKey, kind, name, true);
});
for (const pref in PREFS) openPref(maxed, pref);
Object.assign(maxed.gameProgress, {
  isFirstRun: false,
  legacyChapterFinished: true,
  alreadyShowCollectionTip: true,
  alreadyShowAutoUnlockINTip: true,
  challengeModeRank: 548,
  money: [1023, 1023, 1023, 1023, 1023],
});
maxed.profile!.avatar = pick(Object.keys(game().avatars));
await storeSave(id, pack(await buildSave(unlock(maxed))));
await setLook(me.public, {
  intro: "",
  avatar: maxed.profile!.avatar,
  background: "",
  unlisted: false,
});
await importRecords(
  me.public,
  maxed.songs
    .flatMap((song) =>
      song.levels.flatMap((record, i) =>
        record ? [`${song.rawSongId}\t${LEVELS[i]}\t1000000\t100\t1`] : [],
      ),
    )
    .join("\n"),
);
console.log(`seeded ${PLAYERS} players and ${replays} replays`);
console.log(`ggmolly's recovery phrase: ${Array.from(phrase, (byte) => words[byte]).join(" ")}`);
process.exit(0);

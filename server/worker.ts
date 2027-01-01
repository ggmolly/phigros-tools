import { existsSync, readFileSync } from "node:fs";
import { and, eq, isNotNull, isNull, type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { catalogManifest } from "../src/catalog";
import {
  decodeReplay,
  factorOf,
  judge,
  Mod,
  REPLAY_SIGNED,
  type ReplayHeader,
  replayHeader,
} from "../src/coo";
import { topics } from "../src/topics";
import { HOUR } from "./cache";
import { challenging, expireChallenges, type Settled, settle, settleFan } from "./challenges";
import { db, lock } from "./db";
import { announceRank, announceReleases } from "./discord";
import { expireEvents } from "./events";
import {
  countFan,
  countFanModded,
  dropUnplayed,
  fanChart,
  fanPath,
  fanTitle,
  keepFans,
  pendingFan,
  reworth,
} from "./fancharts";
import { followGame, loadGame } from "./game";
import { expireUses } from "./interactions/uses";
import { refreshIos } from "./ios";
import { type Compared, chartFile, compare, judgeMatch } from "./judging";
import { flush, log } from "./log";
import { refreshMods } from "./mods";
import { playerId } from "./players";
import { rankedMods, repoint, updatePoints } from "./points";
import { addAchievement, snapshotHistory, snapshotSeen } from "./profiles";
import { punished } from "./punishments";
import {
  announce,
  announceMoved,
  CATALOG_QUEUE,
  CHALLENGES,
  deadLetter,
  deadLetters,
  MATCH_QUEUE,
  type MatchPlayed,
  openQueue,
  type Passed,
  RELEASES_QUEUE,
  RIVALS,
  VERIFY_QUEUE,
} from "./queue";
import { chartPlace, countReplay, passedBy, REPLAY_DIR } from "./replays";
import { fan_modded, fan_replays, match_plays, modded, players, replays } from "./schema";
import { addTotals } from "./tell";
import { bytesOf, copies, int16s, noteOffsets, replayTouches } from "./touches";

// judges replays and room plays, keeps the daily RKS history, the mod catalog and the ios patch up to date
// a replay it can't judge yet waits among the dead letters (queue.ts) until a game update or an admin
loadGame();

// an upload played again on a chart file
function replayOn(chart: string, data: Uint8Array) {
  const { clocks } = decodeReplay(data, true);
  const phc = readFileSync(chart);
  const { header, frames, result } = judge(phc, data, true);
  return compare(phc, header, frames, result, undefined, clocks);
}

// a verified play hitting its notes as another verified one of the same chart did is that one signed again (anyone
// can download a replay), or the player's own given other modifiers: it stops verifying
async function unlessCopied(
  judged: Compared,
  table: typeof replays | typeof fan_replays,
  chart: SQL | undefined,
) {
  if (!judged.same) return;
  const plays = await db
    .select({ sha256: table.sha256, hits: table.hits })
    .from(table)
    .where(and(chart, eq(table.status, "verified"), isNotNull(table.hits)));
  const hits = int16s(judged.hits);
  const original = plays.find((play) => copies(hits, int16s(play.hits!)));
  if (!original) return;
  judged.same = false;
  judged.result.broken = `copied from replay ${original.sha256}`;
}

// what a verified replay's modifiers make of its chart's worth in points
const factorOn = (chart: string, header: ReplayHeader) =>
  rankedMods(header.mods) ? factorOf(readFileSync(chart), header) : 1;

// a replay of a chart of the game, played again on its file. returns a string when it can't be judged yet
function replay(song: string, level: string, header: ReplayHeader, data: Uint8Array) {
  const chart = chartFile(song, level, header);
  if (!existsSync(chart)) return `The site has no chart of ${song} ${level}`;
  const judged = replayOn(chart, data);
  // the chart of another game version may have changed since
  if (!judged.same && header.game !== catalogManifest.gameVersion)
    return `Played on game ${header.game}, its result differs on the site's ${catalogManifest.gameVersion}`;
  return judged;
}

// an upload and its header
function read(sha256: string) {
  const data = readFileSync(`${REPLAY_DIR}/${sha256}.pigeon`);
  return { data, header: replayHeader(data.subarray(0, -REPLAY_SIGNED)) };
}

async function verify(sha256: string): Promise<string | undefined> {
  const [row] = await db.select().from(replays).where(eq(replays.sha256, sha256));
  if (row?.status !== "pending") return;
  const { key, song, level } = row;
  const began = performance.now();
  const { data, header } = read(sha256);
  const judged = replay(song, level, header, data);
  if (typeof judged === "string") return judged;
  const chart = and(eq(replays.song, song), eq(replays.level, level));
  await unlessCopied(judged, replays, chart);
  const { same, result, timing, touches, offsets, hits } = judged;
  const { mods } = header;
  const status = same ? "verified" : "unverified";
  const factor = same ? factorOn(chartFile(song, level, header), header) : 1;
  // judged and counted in one transaction: a verified replay is always on the leaderboard
  const counted = await db.transaction(async (tx) => {
    await lock(tx, key);
    const settled = await tx
      .update(replays)
      .set({ status, result, timing, touches, offsets, hits })
      .where(and(eq(replays.sha256, sha256), eq(replays.status, "pending")))
      .returning({ sha256: replays.sha256 });
    if (!settled.length || !same) return;
    const was = await chartPlace(tx, key, song, level);
    const { raised, moved, counted } = await countReplay(tx, row, header, factor);
    if (!raised) return { was, raised, moved, counted, passed: [] };
    await addAchievement(tx, key, song, level, header.score, timing, header.accuracy, was);
    const passed = await passedBy(tx, song, level, was?.score ?? -1, header.score);
    return { was, raised, moved, counted, passed };
  });
  if (counted?.counted) void addTotals({ players: counted.counted });
  const player = playerId(key);
  if (counted?.raised)
    announceRank(sha256, song, level, counted.was?.place).catch((error) =>
      log.warn("discord.failed", { sha256, error }),
    );
  await passed(key, { song, level, score: header.score, sha256 }, counted?.passed ?? []);
  await challenged(sha256, same, same ? await settle(sha256) : []);
  if (counted) void announce(topics.chart(song, level));
  if (counted?.moved) void announceMoved(player);
  void announce(topics.player(player));
  const ms = Math.round(performance.now() - began);
  log.info("replay.judged", { sha256, player, song, difficulty: level, status, mods, ms });
}

// the games hear of a replay challenges stand on, and of the challenges it settled
async function challenged(replay: string, verified: boolean, settled: Settled[]) {
  if (settled.length || (await challenging(replay)))
    void announce(CHALLENGES, "change", JSON.stringify({ replay, verified, settled }));
}

// those whose best a play passed hear of it
async function passed(
  key: Uint8Array,
  told: Omit<Passed, "player" | "unlisted" | "passed">,
  bests: { key: Uint8Array; score: number }[],
) {
  if (!bests.length) return;
  const [{ unlisted }] = await db
    .select({ unlisted: sql<boolean>`${players.unlisted} or ${punished(players.key)}` })
    .from(players)
    .where(eq(players.key, key));
  const news: Passed = {
    ...told,
    player: playerId(key),
    unlisted,
    passed: bests.map((best) => ({ id: playerId(best.key), score: best.score })),
  };
  void announce(RIVALS, "change", JSON.stringify(news));
}

// a fan chart's replay is judged on the chart its site has, when that's still the file it was played on. a site
// that can't be reached throws, and the replay waits among the dead letters for the next try
async function verifyFan(sha256: string) {
  const [row] = await db.select().from(fan_replays).where(eq(fan_replays.sha256, sha256));
  if (row?.status !== "pending") return;
  const { data, header } = read(sha256);
  const { board, refused = "" } = await fanChart(header);
  const judged = board ? replayOn(fanPath(header.hash), data) : undefined;
  if (judged) await unlessCopied(judged, fan_replays, eq(fan_replays.hash, header.hash));
  const status = judged?.same ? "verified" : "unverified";
  const result = judged?.result ?? { reason: refused };
  const same = judged?.same === true && board !== undefined;
  const factor = same ? factorOn(fanPath(header.hash), header) : 1;
  const { beaten, moved } = await db.transaction(async (tx) => {
    await lock(tx, row.key);
    const settled = await tx
      .update(fan_replays)
      .set({
        status,
        result,
        timing: judged?.timing,
        touches: judged?.touches,
        offsets: judged?.offsets,
        hits: judged?.hits,
      })
      .where(and(eq(fan_replays.sha256, sha256), eq(fan_replays.status, "pending")))
      .returning({ sha256: fan_replays.sha256 });
    if (!settled.length || !same) return { beaten: [], moved: false };
    // a play with modifiers ranks among those with modifiers, where nobody hears they were passed
    const ranked = rankedMods(header.mods);
    if (ranked) await countFanModded(tx, row, board, header, factor);
    const beaten = ranked ? [] : await countFan(tx, row, board, header);
    return { beaten, moved: await updatePoints(tx, row.key) };
  });
  const { site, chart, id: song, difficulty: level, score, hash: file } = header;
  if (beaten.length)
    await passed(
      row.key,
      { song, level, score, sha256, file, title: await fanTitle(file) },
      beaten,
    );
  await challenged(sha256, same, same ? await settleFan(sha256) : []);
  if (same) void announce(topics.fan(board));
  if (moved) void announceMoved(playerId(row.key));
  if (same) void announce(topics.player(playerId(row.key)));
  log.info("fan.judged", { sha256, player: playerId(row.key), site, chart, status, ...result });
}

async function verifyMatch(play: MatchPlayed) {
  const { match, room } = play;
  const player = playerId(Buffer.from(play.key, "hex"));
  const { game, judged, broken } = judgeMatch(play);
  const verified = !broken && judged?.same === true;
  // not judged when the site has no such chart, or may have the one of another game version
  if (!broken && !verified && (!judged || game !== catalogManifest.gameVersion))
    return log.info("match.skipped", { match, player, game });
  await db
    .update(match_plays)
    .set({ verified })
    .where(and(eq(match_plays.match, match), eq(match_plays.key, Buffer.from(play.key, "hex"))));
  log.info("match.judged", { match, player, verified, broken });
  void announce(topics.room(room));
}

// a fan replay that died is tried again alone, after a growing wait (a site that couldn't be reached), then hourly
const BACKOFF = [30_000, 120_000, 600_000, HOUR];
const retries = new Map<string, { tries: number; timer: ReturnType<typeof setTimeout> }>();
const retryFan = (sha256: string) => {
  const { tries = 0, timer } = retries.get(sha256) ?? {};
  clearTimeout(timer);
  const wait = BACKOFF[Math.min(tries, BACKOFF.length - 1)]!;
  const next = setTimeout(
    () =>
      deadLetters(({ sha256: dead }) => dead === sha256)
        .then((taken) => (taken.length ? attempt(sha256) : undefined))
        .catch((error) => log.error("replay.retry.failed", { sha256, error })),
    wait,
  );
  retries.set(sha256, { tries: tries + 1, timer: next });
};

const attempt = (sha256: string) =>
  (sha256.startsWith("fan:") ? verifyFan(sha256.slice(4)) : verify(sha256))
    .catch((error: Error) => {
      log.error("replay.failed", { sha256, error });
      return error.message;
    })
    .then(async (reason) => {
      if (!reason) {
        clearTimeout(retries.get(sha256)?.timer);
        retries.delete(sha256);
        return;
      }
      log.info("replay.dead", { sha256, reason });
      await deadLetter(sha256, reason);
      if (sha256.startsWith("fan:")) retryFan(sha256);
    })
    .catch((error) => log.error("replay.dead.failed", { sha256, error }));

// written hourly so the day's last value stays
const hourly = () =>
  Promise.all([
    snapshotHistory(),
    snapshotSeen(),
    expireEvents(),
    expireUses(),
    expireChallenges(),
    dropUnplayed(),
  ]).catch((error) => log.error("hourly.failed", { error }));
void hourly();
setInterval(hourly, HOUR);

const follow = (what: string, refresh: () => Promise<unknown>) => () =>
  refresh().catch((error) => log.warn("refresh.failed", { what, error }));
let reading: Promise<unknown> | undefined;
const mods = () => (reading ??= follow("mods", refreshMods)().finally(() => (reading = undefined)));
// a release note waits for its pack, so the pack is kept and the site told to show the note before it's posted
const releases = () =>
  follow("phigrospp.ios", refreshIos)()
    .then(() => announce(topics.releases))
    .then(follow("releases", announceReleases));
// GitHub's webhook (server/routes/api/github.post.ts) says when, a burst of events is one run and one more
let releasing = false;
let again = false;
function release() {
  if (releasing) {
    again = true;
    return;
  }
  releasing = true;
  void releases().finally(() => {
    releasing = false;
    if (again) {
      again = false;
      release();
    }
  });
}

// refreshed when the catalog is read (server/routes/catalog) or on POST /api/catalog, at most once a minute: an ask
// within the minute runs at its end
let asked = 0;
let soon: ReturnType<typeof setTimeout> | undefined;
function ask() {
  if (soon) return;
  soon = setTimeout(
    () => {
      soon = undefined;
      asked = Date.now();
      void mods();
    },
    Math.max(0, asked + 60_000 - Date.now()),
  );
}

const channel = await openQueue();
// exit so the container restarts and reconnects, the queue keeps what came meanwhile
channel.on("close", () => {
  log.error("queue.lost");
  void flush().finally(() => process.exit(1));
});
await channel.prefetch(1);
await channel.consume(CATALOG_QUEUE, (message) => {
  if (!message) return;
  channel.ack(message);
  ask();
});
// GitHub may answer a list from before the release for a minute, so it's read once more after that
let later: ReturnType<typeof setTimeout> | undefined;
await channel.consume(RELEASES_QUEUE, (message) => {
  if (!message) return;
  channel.ack(message);
  release();
  clearTimeout(later);
  later = setTimeout(release, 65_000);
});
// what was published while the site was down, GitHub doesn't send it again. hourly for a webhook that got lost
release();
setInterval(release, HOUR);
await channel.consume(MATCH_QUEUE, (message) => {
  if (!message) return;
  const play = JSON.parse(message.content.toString()) as MatchPlayed;
  void verifyMatch(play)
    .catch((error) => log.error("match.failed", { match: play.match, error }))
    .then(() => channel.ack(message));
});
// judges what was uploaded while no worker ran, except the dead letters
const drain = async () => {
  const dead = new Set((await deadLetters()).map(({ letter }) => letter.sha256));
  const pending = await db
    .select({ sha256: replays.sha256 })
    .from(replays)
    .where(eq(replays.status, "pending"));
  const fans = (await pendingFan()).map(({ sha256 }) => ({ sha256: `fan:${sha256}` }));
  const waiting = [...pending, ...fans].filter(({ sha256 }) => !dead.has(sha256));
  for (const { sha256 } of waiting) await attempt(sha256);
  return waiting.length;
};
const pending = await drain();

// replays verified before their touches or notes' offsets were kept get them, 20 at a time between other work. one
// whose chart file is gone keeps its grid with no offsets, so it's never taken again
const BACKFILL = 20;
function touchesOf(sha256: string, chart: string) {
  const { touches, offsets, hits } = replayTouches(read(sha256).data, chart);
  const notes = existsSync(chart) ? noteOffsets(readFileSync(chart), hits) : new Int16Array();
  return { touches: bytesOf(touches), offsets: bytesOf(offsets), hits: bytesOf(notes) };
}
async function backfill() {
  let count = 0;
  for (;;) {
    const rows = await db
      .select({
        sha256: replays.sha256,
        song: replays.song,
        level: replays.level,
        header: replays.header,
      })
      .from(replays)
      .where(and(eq(replays.status, "verified"), isNull(replays.hits)))
      .limit(BACKFILL);
    const fans = rows.length
      ? []
      : await db
          .select({ sha256: fan_replays.sha256, header: fan_replays.header })
          .from(fan_replays)
          .where(and(eq(fan_replays.status, "verified"), isNull(fan_replays.hits)))
          .limit(BACKFILL);
    if (!rows.length && !fans.length) break;
    for (const { sha256, song, level, header } of rows)
      await db
        .update(replays)
        .set(touchesOf(sha256, chartFile(song, level, header)))
        .where(eq(replays.sha256, sha256));
    for (const { sha256, header } of fans)
      await db
        .update(fan_replays)
        .set(touchesOf(sha256, fanPath(header.hash)))
        .where(eq(fan_replays.sha256, sha256));
    count += rows.length + fans.length;
    await Bun.sleep(50);
  }
  if (count) log.info("touches.backfilled", { count });
}
void backfill().catch((error) => log.error("touches.failed", { error }));
// a game update brings the charts dead letters waited for
const redrain = (taken: Parameters<typeof deadLetters>[0]) =>
  deadLetters(taken)
    .then(drain)
    .catch((error) => log.error("drain.failed", { error }));
// a replay that can't be read is left as it is, the others still count
async function eachReplay<T extends { sha256: string }>(
  rows: T[],
  run: (row: T) => Promise<unknown>,
) {
  for (const row of rows)
    await run(row).catch((error) => log.error("rerate.failed", { sha256: row.sha256, error }));
}

// the modded bests whose factor a migration cleared get it again from their replay
async function refactor() {
  const rows = await db
    .select({ sha256: modded.sha256, song: modded.song, level: modded.level })
    .from(modded)
    .where(isNull(modded.factor));
  await eachReplay(rows, async ({ sha256, song, level }) => {
    const { header } = read(sha256);
    const chart = chartFile(song, level, header);
    if (existsSync(chart))
      await db
        .update(modded)
        .set({ factor: factorOn(chart, header) })
        .where(eq(modded.sha256, sha256));
  });
  const fans = await db
    .select({ sha256: fan_modded.sha256 })
    .from(fan_modded)
    .where(isNull(fan_modded.factor));
  await eachReplay(fans, async ({ sha256 }) => {
    const { header } = read(sha256);
    const chart = fanPath(header.hash);
    if (existsSync(chart))
      await db
        .update(fan_modded)
        .set({ factor: factorOn(chart, header) })
        .where(eq(fan_modded.sha256, sha256));
  });
}

// the modded bests kept before Sudden Death and Perfect stopped counting as modifiers count again without them
async function rerank() {
  const unranked = (mods: AnyPgColumn) => sql`${mods} & ${Mod.SD | Mod.PF} <> 0`;
  const rows = await db
    .select({
      sha256: modded.sha256,
      key: modded.key,
      song: modded.song,
      level: modded.level,
      factor: modded.factor,
    })
    .from(modded)
    .where(and(unranked(modded.mods), isNotNull(modded.factor)));
  await eachReplay(rows, (row) =>
    db.transaction(async (tx) => {
      await lock(tx, row.key);
      await tx.delete(modded).where(eq(modded.sha256, row.sha256));
      await countReplay(tx, row, read(row.sha256).header, row.factor!);
    }),
  );
  const fans = await db
    .select({
      sha256: fan_modded.sha256,
      key: fan_modded.key,
      board: fan_modded.board,
      factor: fan_modded.factor,
    })
    .from(fan_modded)
    .where(and(unranked(fan_modded.mods), isNotNull(fan_modded.factor)));
  await eachReplay(fans, (row) =>
    db.transaction(async (tx) => {
      await lock(tx, row.key);
      await tx.delete(fan_modded).where(eq(fan_modded.sha256, row.sha256));
      const { header } = read(row.sha256);
      if (rankedMods(header.mods)) await countFanModded(tx, row, row.board, header, row.factor!);
      else await countFan(tx, row, row.board, header);
      await updatePoints(tx, row.key);
    }),
  );
  if (rows.length + fans.length) log.info("modded.reranked", { count: rows.length + fans.length });
}

// a game update changes constants, a published chapter its difficulties
const rerate = follow("points", () => reworth().then(refactor).then(rerank).then(repoint));
followGame(() => {
  void redrain(() => true);
  void rerate();
});
// the fan replays already dead start their retries
for (const { letter } of await deadLetters())
  if (letter.sha256.startsWith("fan:")) retryFan(letter.sha256);
void follow("fan charts", keepFans)();
void rerate();
// the next replay is only handed over once this one is acked
await channel.consume(VERIFY_QUEUE, (message) => {
  if (message) void attempt(message.content.toString()).then(() => channel.ack(message));
});
log.info("start", { queue: VERIFY_QUEUE, pending });

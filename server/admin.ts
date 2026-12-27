import { readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { and, desc, eq, inArray, like, or, type SQL, sql } from "drizzle-orm";
import { getCookie, type H3Event, HTTPError } from "nitro/h3";
import * as v from "valibot";
import { decodeReplay, REPLAY_SIGNED } from "../src/coo";
import { tagOf } from "../src/plays";
import { permanent } from "../src/punishments";
import { ROLES } from "../src/roles";
import { topics } from "../src/topics";
import { cached } from "./cache";
import { measured } from "./clocks";
import { config } from "./config";
import { db } from "./db";
import { fanBoards, hideFan } from "./fancharts";
import { punished } from "./friends";
import { log } from "./log";
import { likeEscape } from "./page";
import { fold, player, setRole } from "./players";
import { devicesOf, lift, listPunishments, punish } from "./punishments";
import { announce, deadLetters, queueCatalog, queueVerify } from "./queue";
import { infoOf, REPLAY_DIR } from "./replays";
import { behind, erase, move } from "./roadmap";
import { devices, error_marks, fan_replays, labels, players, replays, saves } from "./schema";
import { SESSION, sessionPlayer } from "./session";
import {
  botStats,
  minutely,
  peopleNow,
  played,
  rows,
  state,
  storage,
  together,
  traffic,
} from "./stats";
import { post } from "./tell";
import { mint, revoke, tokens } from "./tokens";

// only admins get /admin, anyone else a 404 as if nothing were there
export async function holds(event: H3Event) {
  const who = await sessionPlayer(getCookie(event, SESSION));
  if (!who?.roles.includes("admin")) return undefined;
  // the cookie is signed with the secret (server/session.ts): with the default one, anyone could write an admin's
  if (config.hash_secret === "dev-secret")
    throw new Error("admins need a hash_secret of their own in data/config.toml");
  return who;
}

export async function allowed(event: H3Event) {
  const who = await holds(event);
  if (!who) throw HTTPError.status(404);
  return who;
}

function named(typed: string) {
  const [name = "", number] = typed.trim().split("#");
  return or(
    eq(players.id, name),
    number
      ? and(eq(players.fold, fold(name)), eq(players.number, Number(number)))
      : like(players.fold, `${likeEscape(fold(name))}%`),
  );
}

async function found(typed: string) {
  if (!typed.trim()) return [];
  const matched = await db
    .select()
    .from(players)
    .where(named(typed))
    .orderBy(desc(players.seen))
    .limit(10);
  return Promise.all(
    matched.map(async ({ key, fold: _, avatar, background, intro, ...player }) => {
      const { counts, ...rest } = await together({
        counts: rows<Record<string, number>>(
          sql`select (select count(*) from plays where key = ${key})::int plays,
            (select count(*) from replays where key = ${key} and status = 'verified')::int verified,
            (select count(*) from replays where key = ${key} and status = 'unverified')::int unverified,
            (select count(*) from replays where key = ${key} and status = 'cheated')::int cheated,
            (select count(*) from replays where key = ${key} and status = 'pending')::int pending,
            (select count(*) from friends where player = ${key})::int friends`,
        ).then(([counts]) => counts!),
        save: db
          .select({ updated: saves.updated, size: saves.size })
          .from(saves)
          .where(eq(saves.id, player.id))
          .then(([save]) => save),
        devices: db
          .select({
            name: deviceName,
            added: devices.added,
            removed: devices.removed,
          })
          .from(devices)
          .leftJoin(labels, eq(labels.key, devices.key))
          .where(eq(devices.owner, key))
          .orderBy(devices.added),
        punishments: listPunishments(key),
        hardware: devicesOf(key),
      });
      return {
        ...player,
        key: Buffer.from(key).toString("hex"),
        counts,
        ...rest,
      };
    }),
  );
}

const REPLAY = {
  sha256: replays.sha256,
  player: players.id,
  name: players.name,
  number: players.number,
  song: replays.song,
  level: replays.level,
  score: replays.score,
  game: replays.game,
  mods: replays.mods,
  status: replays.status,
  result: replays.result,
  timing: replays.timing,
  created: replays.created,
};

const deviceName = sql<string>`coalesce(${labels.name}, ${devices.name})`;

// a replay of the game's charts or of a fan chart, with what its public file leaves out (GET /api/replays/:id)
async function replayOf(typed: string) {
  const sha256 = typed.trim().split("/").pop() ?? "";
  const [official] = await db
    .select(REPLAY)
    .from(replays)
    .innerJoin(players, eq(players.key, replays.key))
    .where(eq(replays.sha256, sha256));
  const [fan] = official
    ? []
    : await db
        .select({
          sha256: fan_replays.sha256,
          player: players.id,
          name: players.name,
          number: players.number,
          score: fan_replays.score,
          status: fan_replays.status,
          result: fan_replays.result,
          timing: fan_replays.timing,
          created: fan_replays.created,
        })
        .from(fan_replays)
        .innerJoin(players, eq(players.key, fan_replays.key))
        .where(eq(fan_replays.sha256, sha256));
  if (!official && !fan) return null;
  const sent = readFileSync(`${REPLAY_DIR}/${sha256}.pigeon`);
  const { header, frames, clocks } = decodeReplay(sent, true);
  const key = sent.subarray(-REPLAY_SIGNED, -64);
  const [device] = await db
    .select({ name: deviceName })
    .from(devices)
    .leftJoin(labels, eq(labels.key, devices.key))
    .where(eq(devices.key, key));
  const { id: song, difficulty: level, game, mods } = header;
  return {
    ...(official ?? { ...fan!, song, level, game, mods }),
    fan: !official,
    header,
    clocks: measured(frames, clocks, mods),
    signer: { key: key.toString("hex"), name: device?.name },
  };
}

type Asked = Record<string, unknown>;

const replaysOf = ({ status, game, player }: Asked) =>
  db
    .select(REPLAY)
    .from(replays)
    .innerJoin(players, eq(players.key, replays.key))
    .where(
      and(
        status ? eq(replays.status, String(status)) : undefined,
        game ? eq(replays.game, Number(game)) : undefined,
        player ? named(String(player)) : undefined,
      ),
    )
    .orderBy(desc(replays.created))
    .limit(100);

const offered = cached(
  () =>
    together({
      players: db
        .select({ name: players.name, number: players.number })
        .from(players)
        .orderBy(desc(players.seen))
        .limit(2000),
      games: rows<{ game: number; unverified: number }>(
        sql`select game, (count(*) filter (where status = 'unverified'))::int unverified
          from replays group by 1 order by 1 desc`,
      ),
    }),
  minutely,
);

async function dead() {
  const letters = new Map((await deadLetters()).map(({ letter }) => [letter.sha256, letter]));
  if (!letters.size) return [];
  const found = await db
    .select(REPLAY)
    .from(replays)
    .innerJoin(players, eq(players.key, replays.key))
    .where(inArray(replays.sha256, [...letters.keys()]));
  return found
    .map((replay) => ({ ...replay, ...letters.get(replay.sha256)! }))
    .sort((a, b) => b.at - a.at);
}

const span = (query: Asked) => Math.min(365, Math.max(1, Math.floor(Number(query.days)) || 30));

export const ASKED = {
  // an idea of the roadmap as only admins see it
  idea: (query: Asked) => behind(String(query.id)),
  state,
  storage,
  offered,
  traffic: (query: Asked) => traffic(span(query)),
  discord: (query: Asked) => botStats(span(query)),
  players: (query: Asked) => peopleNow(span(query)),
  game: (query: Asked) => played(span(query)),
  player: (query: Asked) => found(String(query.q ?? "")),
  replay: (query: Asked) => replayOf(String(query.q ?? "")),
  replays: replaysOf,
  marks: () => db.select().from(error_marks),
  dead,
  fans: fanBoards,
  tokens,
  punishments: () => listPunishments(),
};

// an empty text means every dead letter
async function takeDead(sha256: string) {
  const taken = await deadLetters((letter) => !sha256 || letter.sha256 === sha256);
  return [...new Set(taken.filter(({ take }) => take).map(({ letter }) => letter.sha256))];
}

const Mark = v.object({
  source: v.string(),
  message: v.string(),
  state: v.picklist(["", "read", "fixed"]),
  version: v.string(),
});

// after a judge fix, only unverified replays are judged again: verified ones already count
async function judge(which: SQL | undefined) {
  const again = await db
    .update(replays)
    .set({ status: "pending", result: null })
    .where(and(which, eq(replays.status, "unverified")))
    .returning({ sha256: replays.sha256 });
  if (!again.length) throw HTTPError.status(404);
  const judged = new Set(again.map(({ sha256 }) => sha256));
  infoOf.drop((of) => judged.has(of));
  offered.clear();
  await Promise.all(again.map(({ sha256 }) => queueVerify(sha256)));
}

const Punished = v.object({
  id: v.string(),
  kind: v.picklist(["shadow", "ban"]),
  // null never ends
  until: v.nullable(v.pipe(v.number(), v.integer())),
  message: v.pipe(v.string(), v.maxLength(500)),
  noSync: v.boolean(),
  devices: v.boolean(),
});

const Given = v.object({ id: v.string(), role: v.picklist(ROLES), held: v.boolean() });

export const DONE = {
  // an idea of the roadmap to another stage, and one or a reply under it deleted
  stage: move,
  erase,
  judge: (sha256: string) => judge(eq(replays.sha256, sha256)),
  judgeAll: (game: string) => judge(eq(replays.game, Number(game))),
  catalog: () => queueCatalog(),
  hideFan: (board: string) => hideFan(board, true),
  showFan: (board: string) => hideFan(board, false),
  // a punishment starts, replacing the one running, and one is lifted. the rankings and the page are read again at
  // once, and it's posted for the admins
  async punish(text: string, who: { key: Uint8Array }) {
    const asked = v.parse(Punished, JSON.parse(text));
    const { player: found, created, expires } = await punish(asked, who.key);
    await Promise.all([announce(topics.ranking), announce(topics.player(asked.id))]);
    punished(asked.id);
    // a broker down only loses the post, not the punishment
    void post({
      t: "punishment",
      id: asked.id,
      player: tagOf(found),
      by: tagOf((await player(who.key))!),
      kind: asked.kind,
      message: asked.message,
      expires,
      permanent: permanent({ created, expires }),
      noSync: asked.noSync,
      devices: asked.devices,
      date: Date.now(),
    }).catch((error) => log.warn("discord.failed", { id: asked.id, error }));
  },
  async lift(text: string) {
    const id = await lift(Number.parseInt(text, 10) || 0);
    await Promise.all([announce(topics.ranking), announce(topics.player(id))]);
  },
  // a role given or taken back. no admin takes back their own, so there is always one left
  async role(text: string, who: { id: string }) {
    const { id, role, held } = v.parse(Given, JSON.parse(text));
    if (id === who.id && role === "admin") throw HTTPError.status(400);
    await setRole(id, role, held);
    await Promise.all([announce(topics.ranking), announce(topics.player(id))]);
  },
  async retryDead(sha256: string) {
    await Promise.all((await takeDead(sha256)).map(queueVerify));
  },
  // the replay and its file are deleted
  async dropDead(sha256: string) {
    const dropped = await takeDead(sha256);
    if (!dropped.length) return;
    // a replay judged since keeps its file
    const deleted = await db
      .delete(replays)
      .where(and(inArray(replays.sha256, dropped), eq(replays.status, "pending")))
      .returning({ sha256: replays.sha256 });
    await Promise.all(
      deleted.map(({ sha256 }) => rm(`${REPLAY_DIR}/${sha256}.pigeon`, { force: true })),
    );
  },
  // an empty state removes the mark
  async mark(text: string, who: { id: string }) {
    const { state, ...of } = v.parse(Mark, JSON.parse(text));
    const mark = { ...of, state, at: Date.now(), by: who.id };
    if (state)
      await db
        .insert(error_marks)
        .values(mark)
        .onConflictDoUpdate({ target: [error_marks.source, error_marks.message], set: mark });
    else
      await db
        .delete(error_marks)
        .where(and(eq(error_marks.source, of.source), eq(error_marks.message, of.message)));
  },
  // a token for an admin's agent (server/tokens.ts), and one taken back
  token: mint,
  dropToken: revoke,
};
export const did = (who: { id: string }, what: string, text: string) =>
  log.info(`admin.${what}`, { player: who.id, text });

import type { Peer } from "crossws";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { type H3Event, HTTPError } from "nitro/h3";
import * as v from "valibot";
import type { PlayerName } from "../src/plays";
import { topics } from "../src/topics";
import { signedRival, socketRival } from "./auth";
import {
  dropBetween,
  dropUnverified,
  keep,
  replayOf,
  type Settled,
  sentWith,
  untold,
} from "./challenges";
import { db } from "./db";
import { takeOver } from "./handover";
import { log } from "./log";
import { clean, fold, keyOf, NAME, playerId } from "./players";
import { standing } from "./profiles";
import { noticeOf } from "./punishments";
import { announce, type Passed } from "./queue";
import { roomOf, STREAM } from "./rooms";
import * as t from "./schema";
import { serial } from "./serial";
import {
  Auth,
  Base64,
  count,
  fail,
  failed,
  greet,
  heard,
  hex,
  limiter,
  send,
  text,
} from "./socket";

// wire protocol: see the wiki's Friends.md
// sockets, site requests and timers all run through `turn`, so a list never arrives after a newer one

const DOMAIN = "phigros.tools friends v1\0"; // the same key signs requests, replays and rooms
const MAX_ASKED = 200; // friends and requests sent, and requests a player waits to answer
const AWAY = 30_000;
const ANNOUNCE = 2000;
// per minute
const LIMITS = { add: 10, remove: 30, invite: 6, follow: 30, challenge: 6 };

interface Presence {
  player: PlayerName;
  key: Uint8Array;
  // undefined while the connection is down, then `away` makes them offline
  peer?: Peer;
  away?: ReturnType<typeof setTimeout>;
  visible: boolean;
  spectating: boolean;
  rivals: Rivals;
  // older games don't hear of challenges
  challenges: boolean;
  // games before protocol 2 don't hear of their points
  protocol: number;
  // `play` tells a play apart from the next one of the same chart, a fan chart has its `file` (sha512) and title
  playing: { id: string; level: string; play: number; file?: string; title?: string } | null;
  // kept for friends who follow the play late
  chunks: string[];
  size: number;
  watchers: Set<Presence>;
  follows?: Presence;
  announced: number;
  announcing?: ReturnType<typeof setTimeout>;
}

const HEARS = ["everyone", "friends", "none"] as const;
type Rivals = (typeof HEARS)[number];

interface Session {
  nonce: string;
  presence?: Presence;
}

const online = new Map<string, Presence>(); // by player id
const sessions = new Map<Peer, Session>();
let plays = 0;

const turn = serial();
const limited = limiter(LIMITS);
const { friends, players } = t;

function listed(key: Uint8Array) {
  const asked = db.select({ key: friends.friend }).from(friends).where(eq(friends.player, key));
  const asking = db.select({ key: friends.player }).from(friends).where(eq(friends.friend, key));
  const [mine, theirs] = [inArray(players.key, asked), inArray(players.key, asking)];
  return db
    .select({ player: NAME, mine: mine.mapWith(Boolean), theirs: theirs.mapWith(Boolean) })
    .from(players)
    .where(or(mine, theirs))
    .orderBy(players.fold, players.number);
}

export async function friendships(key: Uint8Array) {
  return (await listed(key)).map(({ mine, theirs, player }) => {
    const friend = mine && theirs ? online.get(player.id) : undefined;
    const shown = friend?.visible ? friend : undefined;
    const room = shown && roomOf(player.id);
    return {
      player,
      state: !theirs ? "outgoing" : mine ? "friend" : "incoming",
      online: shown !== undefined,
      playing: shown?.playing ?? null,
      watch: shown !== undefined && shown.chunks.length > 0,
      room: room && !room.password ? { id: room.id, name: room.name } : null,
    };
  });
}

// the browsers signed in to these players show a new friends list or challenges
const relist = (...ids: string[]) => Promise.all(ids.map((id) => announce(topics.friends(id))));

const tell = async (p: Presence | undefined) =>
  p && send(p.peer, { t: "friends", friends: await friendships(p.key) });

// friends are two players who both asked the other
async function friendOf(p: { key: Uint8Array }, other: { key: Uint8Array }) {
  const asks = (from: { key: Uint8Array }, to: { key: Uint8Array }) =>
    and(eq(friends.player, from.key), eq(friends.friend, to.key));
  return (await db.$count(friends, or(asks(p, other), asks(other, p)))) === 2;
}

// changes within `ANNOUNCE` are sent once it passes, as they are then, so nobody can flood their friends
async function shout(p: Presence) {
  if (p.announcing) return;
  const wait = p.announced + ANNOUNCE - Date.now();
  if (wait > 0) {
    p.announcing = setTimeout(() => {
      p.announcing = undefined;
      turn(() => shout(p)).catch(failed());
    }, wait);
    return;
  }
  p.announced = Date.now();
  void announce(topics.adminState);
  const mutual = (await listed(p.key)).filter((row) => row.mine && row.theirs);
  await Promise.all([
    ...mutual.map((row) => tell(online.get(row.player.id))),
    relist(...mutual.map((row) => row.player.id)),
  ]);
}

function unfollow(p: Presence) {
  p.follows?.watchers.delete(p);
  p.follows = undefined;
}

function stop(p: Presence) {
  for (const watcher of p.watchers) watcher.follows = undefined;
  p.watchers.clear();
  p.chunks = [];
  p.size = 0;
}

const Message = v.variant("t", [
  Auth,
  v.object({
    t: v.literal("status"),
    visible: v.boolean(),
    spectating: v.boolean(),
    rivals: v.optional(v.picklist(HEARS), "none"),
    challenges: v.optional(v.boolean(), false),
  }),
  v.object({ t: v.literal("add"), player: text(64) }),
  v.object({ t: v.literal("remove"), player: text(16) }),
  v.object({
    t: v.literal("playing"),
    song: text(128),
    level: text(16),
    file: v.optional(hex(64)),
    title: v.optional(text(256)),
  }),
  v.object({ t: v.literal("frames"), data: Base64 }),
  v.object({ t: v.literal("follow"), player: text(16), from: count(100_000) }),
  v.object({ t: v.literal("invite"), player: text(16) }),
  v.object({
    t: v.literal("challenge"),
    player: text(16),
    song: text(128),
    level: text(16),
    mods: count(2 ** 31),
    score: count(1_000_000),
    file: v.optional(hex(64)),
  }),
]);
type Message = v.InferOutput<typeof Message>;

async function auth(peer: Peer, session: Session, m: Extract<Message, { t: "auth" }>) {
  const who = await socketRival(peer, "friends", DOMAIN, session.nonce, m);
  if (!who) return;
  const p: Presence = online.get(who.player.id) ?? {
    ...who,
    visible: false,
    spectating: false,
    rivals: "none",
    challenges: false,
    protocol: m.protocol,
    playing: null,
    chunks: [],
    size: 0,
    watchers: new Set(),
    announced: 0,
  };
  if (p.peer && p.peer !== peer) {
    // another device of the same player takes the place, and its play is forgotten
    fail(p.peer, "elsewhere");
    stop(p);
    p.playing = null;
  }
  clearTimeout(p.away);
  p.away = undefined;
  p.peer = peer;
  p.player = who.player;
  p.protocol = m.protocol;
  online.set(p.player.id, p);
  void announce(topics.adminState);
  session.presence = p;
  send(peer, {
    t: "welcome",
    player: p.player,
    playing: p.playing !== null,
    ...(await standing(p.key)),
  });
  log.info("friends.online", { player: p.player.id });
  await tell(p);
  await back?.(p.player.id, p.key);
}

export async function keyFor(typed: string) {
  if (/^[0-9a-f]{12}$/.test(typed)) return keyOf(typed);
  const [, name, number] = /^(.*)#(\d{1,4})$/.exec(typed.trim()) ?? [];
  if (name === undefined) return undefined;
  const [tagged] = await db
    .select({ key: players.key })
    .from(players)
    .where(and(eq(players.fold, fold(clean(name))), eq(players.number, Number(number))));
  return tagged?.key;
}

type Who = { player: PlayerName; key: Uint8Array };

// asks or accepts, returns the refusal code if any
export async function befriend(who: Who, typed: string) {
  if (limited(who.player.id, "add")) return "slow";
  const key = await keyFor(typed);
  if (!key) return "unknown";
  if (playerId(key) === who.player.id) return "self";
  if ((await db.$count(friends, eq(friends.player, who.key))) >= MAX_ASKED) return "full";
  const added = await db
    .insert(friends)
    .values({ player: who.key, friend: key, added: Date.now() })
    .onConflictDoNothing()
    .returning();
  if (!added.length) return;
  // past `MAX_ASKED` pending requests to a player, the oldest go, friendships stay
  await db.execute(sql`delete from ${friends} where (${friends.player}, ${friends.friend}) in (
    select a.player, a.friend from ${friends} a
    where a.friend = ${key}
      and not exists (select 1 from ${friends} b where b.player = a.friend and b.friend = a.player)
    order by a.added desc offset ${MAX_ASKED})`);
  log.info("friends.add", { player: who.player.id, friend: playerId(key) });
  await Promise.all([
    tell(online.get(playerId(key))),
    tell(online.get(who.player.id)),
    relist(who.player.id, playerId(key)),
  ]);
}

// ends a friendship, declines or takes back a request, returns the refusal code if any
export async function unfriend(who: Who, id: string) {
  if (limited(who.player.id, "remove")) return "slow";
  const key = await keyOf(id);
  if (!key) return;
  const dropped = await db
    .delete(friends)
    .where(
      or(
        and(eq(friends.player, who.key), eq(friends.friend, key)),
        and(eq(friends.player, key), eq(friends.friend, who.key)),
      ),
    )
    .returning();
  if (!dropped.length) return;
  await dropBetween(who.key, key);
  log.info("friends.remove", { player: who.player.id, friend: id });
  const [mine, other] = [online.get(who.player.id), online.get(id)];
  if (mine && other?.follows === mine) unfollow(other);
  if (mine && other && mine.follows === other) unfollow(mine);
  await Promise.all([tell(other), tell(mine), relist(who.player.id, id)]);
}

const REFUSED = { unknown: 404, self: 400, full: 400, slow: 429 };

export async function changed(event: H3Event, change: typeof befriend) {
  const { key, body, found } = await signedRival(event);
  const typed = new TextDecoder().decode(body).slice(0, 64);
  const why = await turn(() => change({ player: found, key }, typed));
  if (why) throw new HTTPError({ status: REFUSED[why], body: { code: why } });
  return friendships(key);
}

async function act(p: Presence, peer: Peer, m: Exclude<Message, { t: "auth" }>) {
  if ((m.t === "invite" || m.t === "follow" || m.t === "challenge") && limited(p.player.id, m.t)) {
    log.warn("friends.limited", { player: p.player.id, kind: m.t });
    return fail(peer, "slow");
  }
  switch (m.t) {
    case "status": {
      const changed = p.visible !== m.visible || p.spectating !== m.spectating;
      const { visible, spectating, rivals, challenges } = m;
      Object.assign(p, { visible, spectating, rivals, challenges });
      if (!m.visible || !m.spectating) stop(p);
      if (changed) await shout(p);
      return offer(p);
    }
    case "add":
    case "remove": {
      const why = await (m.t === "add" ? befriend(p, m.player) : unfriend(p, m.player));
      if (why) fail(peer, why);
      return;
    }
    case "playing": {
      stop(p);
      const id = clean(m.song, 128);
      plays += 1;
      const fan = m.file && { file: m.file, title: clean(m.title ?? "", 128) || id };
      p.playing = id ? { id, level: clean(m.level, 16), play: plays, ...fan } : null;
      if (p.visible) await shout(p);
      return;
    }
    case "frames": {
      const watchable = p.playing && p.visible && p.spectating;
      if (!watchable || p.size + m.data.length > STREAM) return;
      p.chunks.push(m.data);
      p.size += m.data.length;
      const told = JSON.stringify({ t: "frames", player: p.player.id, data: m.data });
      for (const watcher of p.watchers) watcher.peer?.send(told);
      // the first chunk makes the play watchable
      if (p.chunks.length === 1) await shout(p);
      return;
    }
    case "follow": {
      unfollow(p);
      const friend = online.get(m.player);
      if (!friend?.chunks.length || !(await friendOf(p, friend))) return;
      log.info("friends.watch", { player: p.player.id, friend: m.player });
      p.follows = friend;
      friend.watchers.add(p);
      for (const data of friend.chunks.slice(m.from))
        send(peer, { t: "frames", player: m.player, data });
      return;
    }
    case "invite": {
      const room = roomOf(p.player.id);
      const friend = online.get(m.player);
      if (!room || !friend || !(await friendOf(p, friend))) return;
      room.invited.add(m.player);
      log.info("friends.invite", { player: p.player.id, friend: m.player, room: room.id });
      return send(friend.peer, { t: "invite", player: p.player, room: room.id, name: room.name });
    }
    case "challenge": {
      const key = await keyOf(m.player);
      if (!key || !(await friendOf(p, { key }))) return;
      const replay = await replayOf(p.key, m);
      if (!replay || replay.status === "unverified" || replay.status === "cheated")
        return fail(peer, replay ? "unverified" : "unsent");
      await keep(p.key, key, replay.sha256, m.file !== undefined);
      await relist(p.player.id, m.player);
      log.info("friends.challenge", {
        player: p.player.id,
        friend: m.player,
        replay: replay.sha256,
      });
      return offer(online.get(m.player));
    }
  }
}

async function offer(p: Presence | undefined) {
  if (!p?.peer || !p.challenges) return;
  for (const { id: _, ...challenge } of await untold(p.key))
    send(p.peer, { t: "challenge", ...challenge });
}

export function open(peer: Peer) {
  sessions.set(peer, { nonce: greet(peer) });
  void announce(topics.adminState);
}

export function message(peer: Peer, raw: string) {
  turn(async () => {
    const session = sessions.get(peer);
    const m = session && heard(peer, Message, raw);
    if (!m) return;
    if (m.t === "auth") return auth(peer, session, m);
    const p = session.presence;
    if (p?.peer !== peer) return fail(peer, "auth");
    await act(p, peer, m);
  }).catch(failed(peer));
}

// a dropped connection stays online for `AWAY`, so friends see nothing of a short cut
function away(p: Presence) {
  p.peer = undefined;
  unfollow(p);
  p.away = setTimeout(() => turn(() => leave(p)).catch(failed()), AWAY);
}

export function closed(peer: Peer) {
  turn(() => {
    const p = sessions.get(peer)?.presence;
    sessions.delete(peer);
    void announce(topics.adminState);
    if (p?.peer === peer) away(p);
  }).catch(failed());
}

// the game may be back by the time this runs
async function leave(p: Presence) {
  if (p.peer) return;
  online.delete(p.player.id);
  void announce(topics.adminState);
  stop(p);
  log.info("friends.offline", { player: p.player.id });
  if (p.visible) await shout(p);
}

export function moved(id: string) {
  turn(async () => {
    const p = online.get(id);
    if (p?.visible) await shout(p);
  }).catch(failed());
}

export function rivals(m: Passed) {
  turn(async () => {
    const beater = online.get(m.player);
    if (!beater?.visible) return;
    const { song, level, score: beat, sha256, file, title } = m;
    for (const { id, score } of m.passed) {
      const p = online.get(id);
      if (!p?.peer || p.rivals === "none") continue;
      if ((p.rivals === "friends" || m.unlisted) && !(await friendOf(p, beater))) continue;
      send(p.peer, {
        t: "beaten",
        player: beater.player,
        song,
        level,
        score: beat,
        was: score,
        replay: sha256,
        file,
        title,
      });
    }
  }).catch(failed());
}

// a punishment just started: the game shows its notice at once, and a ban closes friends to it
export function punished(id: string) {
  turn(async () => {
    const p = online.get(id);
    if (!p?.peer || p.protocol < 4) return;
    const notice = await noticeOf(p.key);
    if (notice) send(p.peer, { t: "punishment", ...notice });
    if (notice?.banned) fail(p.peer, "banned");
  }).catch(failed());
}

// what server/tournaments.ts tells a player whose game is back: this module can't import it
let back: ((id: string, key: Uint8Array) => Promise<void>) | undefined;
export const whenBack = (does: typeof back) => (back = does);

// a match of a tournament waits for a player in a room, `left` ms more
export function tellMatch(
  id: string,
  m: { name: string; room: string; against: PlayerName; left?: number },
) {
  const p = online.get(id);
  if (p?.peer && p.protocol >= 5) send(p.peer, { t: "match", ...m });
}

// a player's points moved: their game counts the rise up
export function pointed(m: { player: string }) {
  turn(async () => {
    const p = online.get(m.player);
    if (p?.peer && p.protocol >= 2) send(p.peer, { t: "points", ...(await standing(p.key)) });
  }).catch(failed());
}

export function challenged(m: { replay: string; verified: boolean; settled: Settled[] }) {
  turn(async () => {
    if (m.verified)
      for (const { from, to } of await sentWith(m.replay)) {
        await offer(online.get(playerId(to)));
        await relist(playerId(from), playerId(to));
      }
    else
      for (const { from } of await dropUnverified(m.replay)) {
        const p = online.get(playerId(from));
        if (p?.challenges) send(p.peer, { t: "error", code: "unverified" });
        await relist(playerId(from));
      }
    for (const { from, to, ...told } of m.settled) {
      await relist(from.id, to.id);
      const [sender, player] = [online.get(from.id), online.get(to.id)];
      if (sender?.challenges) send(sender.peer, { t: "settled", player: to, sent: true, ...told });
      if (player?.challenges)
        send(player.peer, { t: "settled", player: from, sent: false, ...told });
    }
  }).catch(failed());
}

export const gauges = () => ({ sockets: sessions.size, online: online.size });

// players who chose Offline are left out
export const shown = () =>
  new Map(
    [...online.values()]
      .filter((p) => p.visible)
      .map((p) => [p.player.id, p.playing && { song: p.playing.id, level: p.playing.level }]),
  );

// a deploy hands who is online to the next process (server/handover.ts) as if each connection dropped, so friends see
// nothing of it and a play goes on with its frames. `plays` goes on too, a new play is never told apart from an old one
type KeptPresence = Omit<
  Presence,
  "key" | "peer" | "away" | "watchers" | "follows" | "announcing"
> & {
  key: string;
};
type KeptFriends = { plays: number; online: KeptPresence[] };

export const keptFriends = (): KeptFriends => ({
  plays,
  online: [...online.values()].map(
    ({ key, peer, away, watchers, follows, announcing, ...p }): KeptPresence => ({
      ...p,
      key: Buffer.from(key).toString("hex"),
    }),
  ),
});

const handed = await takeOver<KeptFriends>("friends");
if (handed) plays = handed.plays;
for (const { key, ...kept } of handed?.online ?? []) {
  const p: Presence = { ...kept, key: Buffer.from(key, "hex"), watchers: new Set() };
  online.set(p.player.id, p);
  away(p);
}

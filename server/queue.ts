import amqp, { type ConfirmChannel } from "amqplib";
import type { LiveEvent } from "../src/topics";
import { changed } from "./cache";
import { log } from "./log";

/** The queue of uploaded replays waiting to be judged (server/worker.ts), by their sha256. */
export const VERIFY_QUEUE = "replays.verify";
/** The plays of a room's match to judge (server/worker.ts), from the frames their game streamed. */
export const MATCH_QUEUE = "matches.verify";
/** The replays the worker couldn't judge, with why, until an admin retries or drops them (/admin, Tools). */
export const DEAD_QUEUE = "replays.dead";
/** Asks for the mod catalog to be read again now (server/mods.ts), as a mod's release came out. */
export const CATALOG_QUEUE = "catalog.refresh";
/** What changed, from the server or the worker, for the pages following it (server/live.ts). */
export const EVENTS = "events";
/** The topic of a replay passing others on a chart (server/worker.ts), which friends.ts tells and no page hears. */
export const RIVALS = "rivals";
/** The topic of a verdict on a replay sent as a challenge, or of challenges a play settled (server/challenges.ts). */
export const CHALLENGES = "challenges";
/** What the Discord bot is to post (bot/posts.ts), kept while it's away. */
export const POSTS_QUEUE = "discord.posts";
/** What moved the totals the bot shows (bot/stats.ts): it starts from the totals, so none is kept while it's away. */
export const COUNTS = "discord.counts";
const URL = process.env.AMQP_URL ?? "amqp://localhost";

let channel: Promise<ConfirmChannel> | undefined;

export function openQueue(): Promise<ConfirmChannel> {
  channel ??= amqp
    .connect(URL)
    .then((connection) => {
      // without a listener, a dropped connection's error would crash the server
      connection.on("error", (error) => log.error("queue.error", { error }));
      return connection.createConfirmChannel();
    })
    .then(async (opened) => {
      await opened.assertQueue(VERIFY_QUEUE, { durable: true });
      await opened.assertQueue(DEAD_QUEUE, { durable: true });
      await opened.assertQueue(MATCH_QUEUE, { durable: true });
      await opened.assertQueue(CATALOG_QUEUE);
      await opened.assertExchange(EVENTS, "fanout", { durable: false });
      await opened.assertQueue(POSTS_QUEUE, { durable: true });
      await opened.assertExchange(COUNTS, "fanout", { durable: false });
      opened.on("close", () => {
        channel = undefined;
        log.warn("queue.closed");
      });
      return opened;
    })
    .catch((error) => {
      channel = undefined;
      throw error;
    });
  return channel;
}

/** Asks the worker to judge a replay. One the broker didn't take still gets judged: the worker starts with every pending one. */
export async function queueVerify(sha256: string) {
  try {
    const opened = await openQueue();
    opened.sendToQueue(VERIFY_QUEUE, Buffer.from(sha256), { persistent: true });
    // resolves once the broker has written it to disk
    await opened.waitForConfirms();
  } catch (error) {
    log.error("queue.verify.failed", { sha256, error });
  }
}

/** A play of a kept match, as the worker judges it: what its player said they scored and what they streamed. */
export interface MatchPlayed {
  match: number;
  room: string;
  /** The player's key, in hex. */
  key: string;
  song: string;
  level: string;
  mods: number;
  result: {
    score: number;
    maxcombo: number;
    perfect: number;
    good: number;
    bad: number;
    miss: number;
  };
  /** The replays of the frames streamed, each since the one before, in base64. */
  chunks: string[];
}

/** Asks the worker to judge the plays of a match. A lost one leaves them unjudged, as matches before judging were. */
export async function queueMatch(plays: MatchPlayed[]) {
  try {
    const opened = await openQueue();
    for (const play of plays)
      opened.sendToQueue(MATCH_QUEUE, Buffer.from(JSON.stringify(play)), { persistent: true });
    await opened.waitForConfirms();
  } catch (error) {
    log.error("queue.match.failed", { error });
  }
}

/** A verified replay whose score passed others' best on a chart, which RIVALS carries. */
export interface Passed {
  /** The id of who played it, and whether they're unlisted: only their friends then hear of it. */
  player: string;
  unlisted: boolean;
  song: string;
  level: string;
  score: number;
  sha256: string;
  /** The ids of the players passed, with their best. */
  passed: { id: string; score: number }[];
}

export interface DeadLetter {
  sha256: string;
  reason: string;
  at: number;
}

/** Puts a replay the worker couldn't judge aside, with why. */
export async function deadLetter(sha256: string, reason: string) {
  const opened = await openQueue();
  const letter: DeadLetter = { sha256, reason, at: Date.now() };
  opened.sendToQueue(DEAD_QUEUE, Buffer.from(JSON.stringify(letter)), { persistent: true });
  await opened.waitForConfirms();
}

/**
 * Takes out the dead letters `taken` picks and puts the others back, in their order. With none picked it only reads
 * them: what /admin lists.
 */
export async function deadLetters(taken: (letter: DeadLetter) => boolean = () => false) {
  const opened = await openQueue();
  const read: { letter: DeadLetter; take: boolean }[] = [];
  const kept: amqp.GetMessage[] = [];
  // what's read stays unacknowledged until all are: none comes back before the end
  for (let got = await opened.get(DEAD_QUEUE); got; got = await opened.get(DEAD_QUEUE)) {
    const letter = JSON.parse(got.content.toString()) as DeadLetter;
    const take = taken(letter);
    read.push({ letter, take });
    if (take) opened.ack(got);
    else kept.push(got);
  }
  // one by one: the channel may hold a replay the worker is judging, which isn't theirs to put back
  for (const message of kept) opened.nack(message, false, true);
  return read;
}

/** Asks the worker to read the mod catalog again. A lost ask only waits for its next quarter hour. */
export async function queueCatalog() {
  try {
    (await openQueue()).sendToQueue(CATALOG_QUEUE, Buffer.from(""));
  } catch (error) {
    log.error("queue.catalog.failed", { error });
  }
}

/** Tells the pages following a topic that something changed. A lost one only waits for their next reconnect. */
export async function announce(topic: string, event: LiveEvent = "change", data = "") {
  // the next request may come before the broker brings it back
  changed(topic);
  try {
    (await openQueue()).publish(EVENTS, "", Buffer.from(JSON.stringify({ topic, event, data })));
  } catch (error) {
    log.error("queue.announce.failed", { topic, sent: event, error });
  }
}

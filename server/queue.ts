import amqp, { type ConfirmChannel } from "amqplib";
import { type LiveEvent, topics } from "../src/topics";
import { changed } from "./cache";
import { log, onSent } from "./log";

export const VERIFY_QUEUE = "replays.verify";
export const MATCH_QUEUE = "matches.verify";
export const DEAD_QUEUE = "replays.dead";
export const CATALOG_QUEUE = "catalog.refresh";
// a Phigros++ release was published on GitHub (server/routes/api/github.post.ts)
export const RELEASES_QUEUE = "releases.published";
export const EVENTS = "events";
// friends.ts tells these to games, no page hears them
export const RIVALS = "rivals";
export const CHALLENGES = "challenges";
export const POINTS = "points";
// kept while the bot is away
export const POSTS_QUEUE = "discord.posts";
// not kept while the bot is away, it starts from the totals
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
      await opened.assertQueue(RELEASES_QUEUE, { durable: true });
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

// the Logs tab follows what is stored. only on a channel already open and without a log line of its own on failure,
// which would be stored and announce again
onSent(() => {
  const message = JSON.stringify({ topic: topics.adminLogs, event: "change", data: "" });
  void channel
    ?.then((opened) => opened.publish(EVENTS, "", Buffer.from(message)))
    .catch(() => undefined);
});

// resolves once the broker has written them to disk
export async function keep(queue: string, messages: (string | Buffer)[]) {
  const opened = await openQueue();
  for (const message of messages)
    opened.sendToQueue(queue, Buffer.from(message), { persistent: true });
  await opened.waitForConfirms();
}

// a replay the broker lost is still judged, the worker starts with every pending one. a fan chart's is named
// `fan:<sha256>`
export async function queueVerify(sha256: string) {
  try {
    await keep(VERIFY_QUEUE, [sha256]);
  } catch (error) {
    log.error("queue.verify.failed", { sha256, error });
  }
}

export interface MatchPlayed {
  match: number;
  room: string;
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
  // base64 replays, each of the frames since the one before
  chunks: string[];
}

// a lost message leaves the plays unjudged, as before matches were judged
export async function queueMatch(plays: MatchPlayed[]) {
  try {
    await keep(
      MATCH_QUEUE,
      plays.map((play) => JSON.stringify(play)),
    );
  } catch (error) {
    log.error("queue.match.failed", { error });
  }
}

export interface Passed {
  // an unlisted player's passes are only told to their friends
  player: string;
  unlisted: boolean;
  song: string;
  level: string;
  score: number;
  sha256: string;
  passed: { id: string; score: number }[];
  // a fan chart's file (sha512) and title, its `song` is the game's id of it
  file?: string;
  title?: string;
}

export interface DeadLetter {
  sha256: string;
  reason: string;
  at: number;
}

export const deadLetter = (sha256: string, reason: string) =>
  keep(DEAD_QUEUE, [JSON.stringify({ sha256, reason, at: Date.now() } satisfies DeadLetter)]);

// takes out the letters `taken` picks and puts the others back in order, by default it only reads them
export async function deadLetters(taken: (letter: DeadLetter) => boolean = () => false) {
  const opened = await openQueue();
  const read: { letter: DeadLetter; take: boolean }[] = [];
  const kept: amqp.GetMessage[] = [];
  // nothing is acked until all are read, so no letter comes back during the loop
  for (let got = await opened.get(DEAD_QUEUE); got; got = await opened.get(DEAD_QUEUE)) {
    const letter = JSON.parse(got.content.toString()) as DeadLetter;
    const take = taken(letter);
    read.push({ letter, take });
    if (take) opened.ack(got);
    else kept.push(got);
  }
  // one by one: the channel may also hold a replay the worker is judging, which isn't ours to put back
  for (const message of kept) opened.nack(message, false, true);
  return read;
}

// a lost ask only waits for the next one
export async function queueCatalog() {
  try {
    (await openQueue()).sendToQueue(CATALOG_QUEUE, Buffer.from(""));
  } catch (error) {
    log.error("queue.catalog.failed", { error });
  }
}

// kept until the worker reads it, so a release published while it restarts isn't lost
export async function queueReleases() {
  (await openQueue()).sendToQueue(RELEASES_QUEUE, Buffer.from(""), { persistent: true });
}

// a player's RKS or points moved: the rankings change, and their game hears its points
export const announceMoved = (player: string) =>
  Promise.all([announce(topics.ranking), announce(POINTS, "change", JSON.stringify({ player }))]);

// a lost event only waits for the pages' next reconnect
export async function announce(topic: string, event: LiveEvent = "change", data = "") {
  // the next request may come before the broker echoes it back
  changed(topic);
  try {
    (await openQueue()).publish(EVENTS, "", Buffer.from(JSON.stringify({ topic, event, data })));
  } catch (error) {
    log.error("queue.announce.failed", { topic, sent: event, error });
  }
}

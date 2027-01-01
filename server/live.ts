import type { Peer } from "crossws";
import { serverFetch } from "nitro/app";
import type { LiveEvent } from "../src/topics";
import { changed, heard } from "./cache";
import { challenged, pointed, rivals } from "./friends";
import { log } from "./log";
import { CHALLENGES, EVENTS, openQueue, POINTS, RIVALS } from "./queue";

// a page follows plain topics, or the API paths its loaders read with the topics that change them (src/live.ts)
export type Follow = string | { path: string; topics: string[] };

const SEGMENT = "[^/?#\\s]+";
const QUERY = "(\\?[^#\\s]*)?";
// the GET routes a page may follow, a topic ending with * matches every topic starting with what precedes it. a
// dot segment, plain or escaped, would resolve to another route
export const LIVE_PATH = new RegExp(
  `^(?!.*(/\\.{1,2}(/|\\?|$)|%2[eE]))/(api/(${[
    `players${QUERY}`,
    `players/${SEGMENT}`,
    `charts${QUERY}`,
    `charts/${SEGMENT}/${SEGMENT}${QUERY}`,
    `fancharts${QUERY}`,
    `fancharts/${SEGMENT}${QUERY}`,
    "firsts",
    "rooms",
    `rooms/past${QUERY}`,
    `rooms/${SEGMENT}`,
    "tournaments",
    `tournaments/${SEGMENT}`,
    `replays/${SEGMENT}/info`,
    "ideas\\?kind=[a-z]+",
    "ideas/open",
    `ideas/${SEGMENT}`,
    "home",
    "chartreux",
    "devices",
    "friendships",
    "challenges",
    "favourites",
    `admin/${SEGMENT}${QUERY}`,
    `admin/logs/query${QUERY}`,
  ].join("|")})|catalog/(index\\.json|${SEGMENT}/${SEGMENT}/readme\\.json))$`,
);

// what a path answers with one cookie, read again once for all the pages on it
interface Feed {
  key: string;
  path: string;
  cookie: string;
  lives: Set<Live>;
  timer?: ReturnType<typeof setTimeout>;
  loading?: Promise<string>;
}

// a path a page follows, with the last message it got of it
interface Live {
  peer: Peer;
  topics: string[];
  feed: Feed;
  sent?: string;
}

// changes come through the broker's EVENTS exchange, so the worker's events reach the pages too (see announce)
// RIVALS, CHALLENGES and POINTS go to the games instead (server/friends.ts)
const followers = new Map<string, Set<Peer>>();
const lives = new Map<Peer, Map<string, Live>>();
const feeds = new Map<string, Feed>();
// the lives by topic, those ending with * by what precedes it
const exact = new Map<string, Set<Live>>();
const prefixed = new Map<string, Set<Live>>();

// the game sends a few events in a row after each song
const SETTLE = 250;

const put = <K, V>(map: Map<K, Set<V>>, key: K, value: V) =>
  map.set(key, (map.get(key) ?? new Set()).add(value));

function take<K, V>(map: Map<K, Set<V>>, key: K, value: V) {
  const values = map.get(key);
  values?.delete(value);
  if (!values?.size) map.delete(key);
}

const indexOf = (topic: string) =>
  topic.endsWith("*") ? ([prefixed, topic.slice(0, -1)] as const) : ([exact, topic] as const);

let consuming = false;
let tries = 0;
let again: ReturnType<typeof setTimeout> | undefined;

// tried again once lost, sooner when a page connects meanwhile (server/routes/api/ws.ts)
function retry() {
  consuming = false;
  clearTimeout(again);
  again = setTimeout(consume, Math.min(30_000, 1000 * 2 ** tries++));
}

export function consume() {
  if (consuming) return;
  consuming = true;
  clearTimeout(again);
  openQueue()
    .then(async (channel) => {
      // the pages reconnect, which consumes again and fetches what they missed
      channel.on("close", () => {
        heard(false);
        log.warn("live.broker.lost", { topics: followers.size });
        for (const peers of followers.values()) for (const peer of peers) peer.close(1012);
        for (const peer of lives.keys()) peer.close(1012);
        retry();
      });
      const { queue } = await channel.assertQueue("", { exclusive: true, autoDelete: true });
      await channel.bindQueue(queue, EVENTS, "");
      await channel.consume(
        queue,
        (message) => {
          if (!message) return;
          const text = message.content.toString();
          const { topic, event, data } = JSON.parse(text) as {
            topic: string;
            event: LiveEvent;
            data: string;
          };
          if (topic === RIVALS) return rivals(JSON.parse(data));
          if (topic === CHALLENGES) return challenged(JSON.parse(data));
          if (topic === POINTS) return pointed(JSON.parse(data));
          changed(topic);
          for (const peer of followers.get(topic) ?? []) peer.send(text);
          // a room's view comes every second while it plays, its followers get it whole
          if (event !== "room") settle(topic);
        },
        { noAck: true },
      );
      heard(true);
      tries = 0;
    })
    .catch((error) => {
      log.error("live.broker.failed", { error });
      retry();
    });
}

function settle(topic: string) {
  const due = new Set<Feed>();
  for (const live of exact.get(topic) ?? []) due.add(live.feed);
  for (const [prefix, each] of prefixed)
    if (topic.startsWith(prefix)) for (const live of each) due.add(live.feed);
  for (const feed of due) {
    clearTimeout(feed.timer);
    feed.timer = setTimeout(() => refresh(feed), SETTLE);
  }
}

// each page of the feed gets what changed for it, an older read still going is dropped for the newer one
// a JSON answer is sent as it is, any other text (VictoriaLogs' lines) as a JSON string
function refresh(feed: Feed) {
  feed.timer = undefined;
  const { path, cookie } = feed;
  const loading = serverFetch(path, { headers: { cookie } }).then(async (response) => {
    const text = response.ok && (await response.text());
    const json = response.headers.get("content-type")?.startsWith("application/json");
    return `{"path":${JSON.stringify(path)},"data":${(text && (json ? text : JSON.stringify(text))) || "null"}}`;
  });
  feed.loading = loading;
  loading
    .then((message) => {
      if (feed.loading !== loading) return;
      for (const live of feed.lives) {
        if (live.sent === message) continue;
        live.sent = message;
        live.peer.send(message);
      }
    })
    .catch((error) => log.error("live.fetch.failed", { path, error }))
    .finally(() => {
      if (feed.loading === loading) feed.loading = undefined;
    });
}

function watch(live: Live) {
  for (const topic of live.topics) put(...indexOf(topic), live);
}

function unwatch(live: Live) {
  for (const topic of live.topics) take(...indexOf(topic), live);
}

function drop(live: Live) {
  unwatch(live);
  const { feed } = live;
  feed.lives.delete(live);
  if (feed.lives.size) return;
  clearTimeout(feed.timer);
  feeds.delete(feed.key);
}

// a path is sent as soon as it's followed, so what changed since the page loaded isn't missed
function start(peer: Peer, path: string, topics: string[]): Live {
  const cookie = peer.request.headers.get("cookie") ?? "";
  const key = `${path}\n${cookie}`;
  const feed: Feed = feeds.get(key) ?? { key, path, cookie, lives: new Set() };
  feeds.set(key, feed);
  const live: Live = { peer, topics, feed };
  feed.lives.add(live);
  watch(live);
  if (!feed.loading) refresh(feed);
  return live;
}

function unfollow(peer: Peer, topic: string) {
  peer.unsubscribe(topic);
  take(followers, topic, peer);
}

export function follow(peer: Peer, items: Follow[]) {
  const topics = items.filter((item) => typeof item === "string");
  for (const topic of peer.topics) if (!topics.includes(topic)) unfollow(peer, topic);
  for (const topic of topics) {
    if (peer.topics.has(topic)) continue;
    peer.subscribe(topic);
    put(followers, topic, peer);
  }

  const paths = new Map(
    items.flatMap((item) => (typeof item === "string" ? [] : [[item.path, item.topics] as const])),
  );
  const own = lives.get(peer) ?? new Map<string, Live>();
  for (const [path, live] of own) {
    const now = paths.get(path);
    if (!now) {
      drop(live);
      own.delete(path);
    } else if (now.join("\n") !== live.topics.join("\n")) {
      unwatch(live);
      live.topics = now;
      watch(live);
    }
  }
  for (const [path, topics] of paths) if (!own.has(path)) own.set(path, start(peer, path, topics));
  if (own.size) lives.set(peer, own);
  else lives.delete(peer);
}

export const gauges = () => ({ topics: followers.size });

export const leave = (peer: Peer) => follow(peer, []);

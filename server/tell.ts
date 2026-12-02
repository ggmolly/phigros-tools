import { type Post, TOLD, type Totals } from "../src/bot";
import { seal, secretKey } from "../src/signing";
import { config } from "./config";
import { log, proc } from "./log";
import { COUNTS, openQueue, POSTS_QUEUE } from "./queue";

// what the server and the worker tell the site's Discord bot through the broker (src/bot.ts), each message sealed
/** The site's own key, which signs what it tells its Discord bot and what it answers it. Nothing is told without. */
export const site = config.site_secret
  ? secretKey(Uint8Array.fromHex(config.site_secret))
  : undefined;

// one at a time, so they reach the broker in the order of their times: the bot refuses one older than the last
let telling: Promise<unknown> = Promise.resolve();
let told = 0;
function tell(what: Post | ({ t: "count" } & Totals), send: (bytes: Buffer) => unknown) {
  const signer = site;
  if (!signer) return telling;
  const sent = telling.then(async () => {
    told = Math.max(Date.now(), told + 1);
    const text = JSON.stringify({ ...what, from: proc, time: told });
    await send(Buffer.from(await seal(await signer, TOLD, new TextEncoder().encode(text))));
  });
  telling = sent.catch(() => undefined);
  return sent;
}

/** Has the bot post it to Discord: it's done once the broker has it written to disk. */
export const post = (what: Post) =>
  tell(what, async (bytes) => {
    const opened = await openQueue();
    opened.sendToQueue(POSTS_QUEUE, bytes, { persistent: true });
    await opened.waitForConfirms();
  });

/** Adds to the totals the bot shows. A lost one only waits for the bot to read the totals again. */
export const addTotals = (moved: Partial<Totals>) =>
  tell({ t: "count", players: 0, notes: 0, seconds: 0, ...moved }, async (bytes) =>
    (await openQueue()).publish(COUNTS, "", bytes),
  ).catch((error) => log.error("queue.count.failed", { error }));

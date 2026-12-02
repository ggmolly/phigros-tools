import { Client, Events, GatewayIntentBits } from "discord.js";
import { flush, log } from "../server/log";
import { COUNTS, openQueue, POSTS_QUEUE } from "../server/queue";
import { answer, COMMANDS } from "./commands";
import { config } from "./config";
import { send } from "./posts";
import { heard } from "./site";
import { counted, showStats } from "./stats";

// the Discord bot of phigros.tools, run beside the server and the worker: bun bot.mjs. it shows the site's totals as
// the names of channels, answers commands and posts what the worker has it post. it reads no database and no file of
// the site's, its settings are its environment: it asks the site, and the site tells it through the broker, each signing what it says (src/bot.ts)
const TRIES = 5; // a post Discord refuses is tried again a minute later, this many times

// a player's name may hold a mention: nothing pings unless a message says so
const client = new Client({ intents: [GatewayIntentBits.Guilds], allowedMentions: { parse: [] } });
client.on(Events.InteractionCreate, (asked) => {
  answer(asked).catch((error) => log.error("command.failed", { error }));
});
const ready = new Promise((done) => client.once(Events.ClientReady, done));
await client.login(config.DISCORD_TOKEN);
await ready;
await client.application!.commands.set(COMMANDS, config.GUILD);

const channel = await openQueue();
// the broker went away: exit so the container restarts and reconnects, the queue keeps the posts meanwhile
channel.on("close", () => {
  log.error("queue.lost");
  void flush().then(() => process.exit(1));
});
// the counts are heard before the totals are read, so none is missed between the two
const { queue } = await channel.assertQueue("", { exclusive: true, autoDelete: true });
await channel.bindQueue(queue, COUNTS, "");
await channel.consume(
  queue,
  (message) => {
    if (message) void heard(message.content).then((told) => told?.t === "count" && counted(told));
  },
  { noAck: true },
);
await showStats(client, (error) => log.warn("stats.failed", { error }));

async function post(content: Uint8Array) {
  const told = await heard(content);
  if (!told || told.t === "count") return log.warn("post.refused");
  for (let tries = 1; ; tries++) {
    try {
      await send(client, told);
      return log.info("post.sent", { post: told.t });
    } catch (error) {
      log.warn("post.failed", { post: told.t, tries, error });
      if (tries === TRIES) return;
      await Bun.sleep(60_000);
    }
  }
}
// one at a time, in the order they were told
await channel.prefetch(1);
await channel.consume(POSTS_QUEUE, (message) => {
  if (message) void post(message.content).then(() => channel.ack(message));
});
log.info("start", { queue: POSTS_QUEUE });

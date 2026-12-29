import {
  Client,
  Events,
  GatewayIntentBits,
  type Interaction,
  MessageFlags,
  Partials,
} from "discord.js";
import { flush, log } from "../server/log";
import { COUNTS, openQueue, POSTS_QUEUE } from "../server/queue";
import { config } from "./config";
import { guard, press } from "./guard";
import { choose, moderate, punish } from "./moderation";
import { mark, send } from "./posts";
import { erase, move, open, watch } from "./roadmap";
import { showRules } from "./rules";
import { heard } from "./site";
import { counted, showStats } from "./stats";

// see the README's Discord bot section
const TRIES = 5; // a post Discord refuses is tried again a minute later, this many times

// a player's name may hold a mention: nothing pings unless a message says so
// the roadmap's forums are read: their messages, and the edits of those sent before the bot started
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Message],
  allowedMentions: { parse: [] },
});
// players' commands are the public bot's (server/interactions), this one only has the admins': the buttons of the
// error posts and of what the guard found, and Punish
async function answer(asked: Interaction) {
  if (!asked.isRepliable()) return;
  if (!asked.inCachedGuild() || !asked.member.roles.cache.has(config.ADMIN_ROLE))
    return asked.reply({ content: "Only admins can do this.", flags: MessageFlags.Ephemeral });
  if (asked.isButton())
    return /^(punish|ignore) /.test(asked.customId) ? press(asked) : mark(asked);
  if (asked.isContextMenuCommand()) return choose(asked);
  if (asked.isModalSubmit()) return punish(asked);
}
client.on(Events.InteractionCreate, (asked) => {
  answer(asked).catch(async (error) => {
    log.error("command.failed", { error });
    if (asked.isModalSubmit() && asked.deferred)
      await asked.editReply(`It stopped halfway: ${error.message}`).catch(() => undefined);
  });
});
const ready = new Promise<Client<true>>((done) => client.once(Events.ClientReady, done));
await client.login(config.DISCORD_TOKEN);
const online = await ready;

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
      if (told.t === "idea") await open(online, told);
      else if (told.t === "stage") await move(online, told);
      else if (told.t === "erase") await erase(online, told);
      else await send(client, told);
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
guard(online);
// the rest of the bot goes on without these
watch(online).catch((error) => log.error("roadmap.failed", { error }));
moderate(online).catch((error) => log.error("moderation.failed", { error }));
showRules(online).catch((error) => log.error("rules.failed", { error }));

import {
  type ButtonInteraction,
  ButtonStyle,
  type Client,
  ComponentType,
  Events,
  type Message,
  type SendableChannels,
} from "discord.js";
import { log } from "../server/log";
import { config } from "./config";
import INSTRUCTIONS from "./guard.txt" with { type: "text" };
import { answered, ORANGE, open, RED, YELLOW } from "./moderation";
import { MODDING } from "./rules";

// every message of the server is read by a small model of our own (llama.cpp, the guard of the stack), which answers
// with a digit of guard.txt. what it finds is only told to the admins, who punish or ignore it
// guard.txt is empty here so nobody learns to get around it, deploy.sh fills it

const FINE = 0;
const OWN_MOD = 6; // welcome in the modding forum
const KINDS: Record<number, { label: string; color: number }> = {
  1: { label: "Advertising", color: ORANGE },
  2: { label: "Scam", color: RED },
  3: { label: "Cruelty or threat", color: RED },
  4: { label: "Sexual request, private details or drugs", color: RED },
  5: { label: "Cheating", color: ORANGE },
  [OWN_MOD]: { label: "Mod shared outside the modding forum", color: YELLOW },
};
const SURE = 0.6; // told to the admins past it
const LONGEST = 600; // characters read of a message
const KEPT = { filename: "instructions.bin" };

async function call(path: string, body: object) {
  const response = await fetch(config.GUARD_URL + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180_000),
  });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

const read = (text: string) =>
  call("/v1/chat/completions", {
    messages: [
      { role: "system", content: INSTRUCTIONS.trimEnd() },
      { role: "user", content: `Message:\n"""\n${text}\n"""\nDigit:` },
    ],
    max_tokens: 1,
    temperature: 0,
    logprobs: true,
    top_logprobs: 20,
    chat_template_kwargs: { enable_thinking: false },
  });

// how likely each digit is
async function judge(text: string) {
  // the model sleeps between messages and forgets the instructions, 30 seconds to read again: they're kept in a file
  await call("/slots/0?action=restore", KEPT).catch(() => undefined);
  const { choices, timings } = await read(text);
  if (timings.prompt_n > 1000) {
    await read(""); // so the file holds nobody's message
    await call("/slots/0?action=save", KEPT);
  }
  const odds = Array<number>(7).fill(0);
  for (const { token, logprob } of choices[0].logprobs.content[0].top_logprobs)
    if (/^[0-6]$/.test(token)) odds[Number(token)]! += Math.exp(logprob);
  const sum = odds.reduce((a, b) => a + b);
  return odds.map((odd) => odd / sum);
}

async function look(message: Message<true>) {
  const began = Date.now();
  const odds = await judge(message.content.slice(0, LONGEST));
  const { channel } = message;
  if ((channel.isThread() ? channel.parentId : channel.id) === MODDING) {
    odds[FINE]! += odds[OWN_MOD]!;
    odds[OWN_MOD] = 0;
  }
  const sure = 1 - odds[FINE]!;
  const kind = odds.indexOf(Math.max(...odds.slice(1)), 1);
  log.info("guard.judged", { kind, sure, ms: Date.now() - began });
  if (sure <= SURE) return;
  const { label, color } = KINDS[kind]!;
  const { author, client, content, createdAt, id, url } = message;
  await ((await client.channels.fetch(config.MOD_CHANNEL)) as SendableChannels).send({
    embeds: [
      {
        title: `${author.username}: ${label}`,
        url,
        description: `<@${author.id}>`,
        color,
        fields: [{ name: `In <#${channel.id}>`, value: content.slice(0, 1024) }],
        footer: { text: `${Math.round(sure * 100)}% sure` },
        timestamp: createdAt.toISOString(),
      },
    ],
    components: [
      {
        type: ComponentType.ActionRow,
        components: [
          {
            type: ComponentType.Button,
            style: ButtonStyle.Danger,
            label: "Punish",
            custom_id: `punish ${author.id} ${channel.id} ${id}`,
          },
          {
            type: ComponentType.Button,
            style: ButtonStyle.Secondary,
            label: "Ignore",
            custom_id: `ignore ${kind}`,
          },
        ],
      },
    ],
  });
}

// the buttons under what was found
export async function press(asked: ButtonInteraction<"cached">) {
  const [what, about = "", ...message] = asked.customId.split(" ");
  if (what === "punish") return open(asked, await asked.client.users.fetch(about), message);
  log.info("guard.ignored", { kind: Number(about) });
  return asked.update({ components: answered(`Ignored by @${asked.user.username}`) });
}

export function guard(client: Client<true>) {
  if (!config.GUARD_URL || !INSTRUCTIONS) return;
  let looking = Promise.resolve(); // one at a time
  client.on(Events.MessageCreate, (message) => {
    if (!message.inGuild() || message.guildId !== config.GUILD) return;
    if (message.author.bot || message.system || !message.content) return;
    if (message.member?.roles.cache.has(config.ADMIN_ROLE)) return;
    looking = looking
      .then(() => look(message))
      .catch((error) => log.warn("guard.failed", { error }));
  });
}

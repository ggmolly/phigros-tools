import type { Client, GuildTextBasedChannel } from "discord.js";
import { SITE } from "../src/site";
import { config } from "./config";

export const MODDING = "1571766340895772672"; // the phigros-modding forum

// the server's rules, kept as one message of the rules channel. a punishment names the one broken by its title
export const RULES = [
  {
    title: "Be kind",
    text: "No insults, harassment or hate, here or in the direct messages of people you met here.",
  },
  {
    title: "No spam or ads",
    text: `Share your mod once, as a post in <#${MODDING}>, and put its updates in that same post. Don't ping people about it, and don't advertise other servers.`,
  },
  {
    title: "Keep it safe for everyone",
    text: "Many players here are young: nothing sexual, violent or illegal, and nobody's personal information, yours included.",
  },
  {
    title: "No cheating",
    text: "Don't share or ask for ways to fake scores, replays or saves.",
  },
  {
    title: "Listen to the admins",
    text: "If you disagree with a decision, talk about it calmly with an admin in private. Don't come back with another account.",
  },
];

const RULE = 0x8fdcff; // GLOW of bot/posts.ts

// written when the bot starts, edited when the rules above changed
export async function showRules(client: Client<true>) {
  const channel = (await client.channels.fetch(config.RULES_CHANNEL)) as GuildTextBasedChannel;
  const description = [
    ...RULES.map(({ title, text }, at) => `**${at + 1}. ${title}**\n${text}`),
    `Breaking a rule gets you a warning, a timeout or a ban, by how serious it is. Timeouts and bans show on [phigros.tools](${SITE}/punishments).`,
  ].join("\n\n");
  const message = { embeds: [{ title: "Rules", description, color: RULE }] };
  const sent = await channel.messages.fetch({ limit: 50 });
  const own = sent.find(({ author }) => author.id === client.user.id);
  if (!own) await channel.send(message);
  else if (own.embeds[0]?.description !== description) await own.edit(message);
}

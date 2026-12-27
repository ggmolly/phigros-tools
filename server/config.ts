import { existsSync } from "node:fs";
import * as v from "valibot";

const configSchema = v.object({
  hash_secret: v.optional(v.string(), "dev-secret"),
  // the site's own ed25519 key (hex), which signs what it tells and answers its Discord bot, and the public key
  // (hex) the bot signs what it asks with (server/bot.ts). `bun bot/keys.ts` makes a pair
  site_secret: v.optional(v.string()),
  bot_key: v.optional(v.string()),
  // lets the worker ask GitHub about the catalog's mods more than 60 times an hour (server/mods.ts)
  github_token: v.optional(v.string()),
  // the secret of the webhook of Phigros++'s GitHub repository, which tells the worker a release changed (POST /api/github)
  github_webhook_secret: v.optional(v.string()),
  // the public keys (hex) of the players who see /admin (server/admin.ts)
  admins: v.optional(v.array(v.string()), []),
  // the public keys (hex) of the early supporters, whose profile shows a <3 tag
  supporters: v.optional(v.array(v.string()), []),
  // the public bot (server/interactions): its application id, its public key (hex) Discord signs with, and where
  // answers are sent (the harness scripts/discord-ask.ts serves its own)
  discord_app: v.optional(v.string()),
  discord_key: v.optional(v.string()),
  discord_api: v.optional(v.string(), "https://discord.com/api/v10"),
});

const path = "./data/config.toml";
const raw = existsSync(path) ? Bun.TOML.parse(await Bun.file(path).text()) : {};

export const config = v.parse(configSchema, raw);
// the cookie that names an admin is signed with the secret (server/session.ts): the default one is no secret
if (config.admins.length && config.hash_secret === "dev-secret")
  throw new Error("admins need a hash_secret of their own in data/config.toml");

import * as v from "valibot";

// the bot's settings are its environment (bot.example.env): it reads no file of the site's
const schema = v.object({
  DISCORD_TOKEN: v.string(),
  // the bot's own ed25519 key and the site's public key, in hex (`bun bot/keys.ts`)
  BOT_SECRET: v.string(),
  SITE_KEY: v.string(),
  // where the app answers the bot, inside their stack
  SITE_URL: v.optional(v.string(), "http://localhost:3000"),
  GUILD: v.string(),
  // the channels the new top 10 places, the release notes, the new errors (for the admins), the new players and
  // the punishments (for the admins) are posted in
  RANKS_CHANNEL: v.string(),
  RELEASES_CHANNEL: v.string(),
  ERRORS_CHANNEL: v.string(),
  NEWCOMERS_CHANNEL: v.string(),
  BANS_CHANNEL: v.string(),
  // the channel of the server's rules (bot/rules.ts)
  RULES_CHANNEL: v.string(),
  // where the admins are told what the guard found, and the llama.cpp server it asks: nothing is read without it
  // (bot/guard.ts)
  MOD_CHANNEL: v.string(),
  GUARD_URL: v.optional(v.string()),
  // the role whose members may mark the errors posted and punish (bot/moderation.ts)
  ADMIN_ROLE: v.string(),
  // the roles members pick to be pinged about the releases and betas of Phigros++ and the site's updates
  STABLE_ROLE: v.string(),
  BETA_ROLE: v.string(),
  SITE_ROLE: v.string(),
  // the channels or categories renamed to the totals
  PLAYERS_CHANNEL: v.string(),
  NOTES_CHANNEL: v.string(),
  HOURS_CHANNEL: v.string(),
  // the forums whose threads are the site's roadmap (bot/roadmap.ts)
  SUGGESTIONS_CHANNEL: v.string(),
  BUGS_CHANNEL: v.string(),
});

export const config = v.parse(schema, process.env);

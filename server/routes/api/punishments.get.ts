import { defineHandler } from "nitro/h3";
import { bans, discordBans } from "../../punishments";

export default defineHandler(async () => {
  const [game, discord] = await Promise.all([bans(), discordBans()]);
  return [...game, ...discord].sort((a, b) => b.created - a.created);
});

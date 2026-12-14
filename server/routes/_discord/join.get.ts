import { defineHandler, getQuery } from "nitro/h3";

// the Join of a player's discord status in a room (mod/mods/presence.lua): discord opens this mobile link of its
// developer portal with the room's id as the secret, its page then opens the game in it
export default defineHandler((event) => {
  const secret = String(getQuery(event).secret ?? "");
  return new Response(null, {
    status: 302,
    headers: { location: /^\w+$/.test(secret) ? `/rooms/${secret}` : "/rooms" },
  });
});

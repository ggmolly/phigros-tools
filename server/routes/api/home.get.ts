import { defineHandler, getCookie } from "nitro/h3";
import { favourites } from "../../favourites";
import { or404 } from "../../page";
import { home, SESSION, sessionPlayer } from "../../session";

// the signed-in player's save and profile (with their roles), for the pages rendered with them, 404 without a valid cookie
export default defineHandler(async (event) => {
  const who = await sessionPlayer(getCookie(event, SESSION));
  if (!who) return or404(undefined);
  const [page, starred] = await Promise.all([home(who.id), favourites(who.key)]);
  return or404(page && { ...page, favourites: starred });
});

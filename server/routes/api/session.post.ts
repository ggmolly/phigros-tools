import { defineHandler, setCookie } from "nitro/h3";
import { signedPlayer } from "../../auth";
import { SESSION, sessionValue } from "../../session";

// a browser signed in to a Phigros++ profile gets the cookie its pages render with, for a year
export default defineHandler(async (event) => {
  const { device, found } = await signedPlayer(event);
  setCookie(event, SESSION, sessionValue(found.id, device), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 365 * 86_400,
  });
  return { ok: true };
});

import { existsSync } from "node:fs";
import { defineHandler } from "nitro/h3";
import { game } from "../../src/game";
import { serveFile, unescaped } from "../files";
import { GAME_DIR } from "../game";

// the game's files at the paths the pages ask for. what data/game lacks falls through to public/, as the card's
// fonts that aren't the song titles'
const GAME_FILES = /^\/(covers|music|chart-data|avatars|fonts\/card)\/|^\/chart-similarity\.bin$/;

export default defineHandler((event) => {
  const { pathname, searchParams } = new URL(event.req.url);
  if (event.req.method !== "GET" || !GAME_FILES.test(pathname)) return;
  const path = unescaped(pathname.slice(1));
  // gameFile names the game's files by the folder they came from (src/game.ts)
  const forever = searchParams.get("v") === game().files;
  if (existsSync(`${GAME_DIR}/${path}`)) return serveFile(GAME_DIR, path, event.req, forever);
});

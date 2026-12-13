import { existsSync } from "node:fs";
import { defineHandler } from "nitro/h3";
import { game } from "../../src/game";
import { FAN_DIR, fanServed } from "../fancharts";
import { serveFile, unescaped } from "../files";
import { GAME_DIR } from "../game";

// what the site keeps of a fan chart for its player (`keep` in server/fancharts.ts), under the sha512 of its file. a
// shader is served as plain text (server/files.ts)
const FAN_FILES =
  /^\/fan\/[0-9a-f]{128}(?:\.phc|\/(?:song\.webm|cover\.jpg|(?:tex|gif)-\d+\.png|gif-\d+\.json|sound-\d+\.webm|video-\d+\.mp4|shader-\d+\.txt))$/;
// the game's files at the paths the pages ask for. what data/game lacks falls through to public/, as the card's
// fonts that aren't the song titles'
const GAME_FILES = /^\/(covers|music|chart-data|avatars|fonts\/card)\/|^\/chart-similarity\.bin$/;

export default defineHandler(async (event) => {
  const { pathname, searchParams } = new URL(event.req.url);
  if (event.req.method !== "GET") return;
  // a hidden board's files and those a player sent fall through to a 404
  if (FAN_FILES.test(pathname))
    return (await fanServed(pathname.slice(5, 133)))
      ? serveFile(FAN_DIR, pathname.slice("/fan/".length), event.req, true)
      : undefined;
  if (!GAME_FILES.test(pathname)) return;
  const path = unescaped(pathname.slice(1));
  // gameFile names the game's files by the folder they came from (src/game.ts)
  const forever = searchParams.get("v") === game().files;
  if (existsSync(`${GAME_DIR}/${path}`)) return serveFile(GAME_DIR, path, event.req, forever);
});

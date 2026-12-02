import { defineHandler, HTTPError } from "nitro/h3";
import { signed } from "../../auth";
import { player } from "../../players";
import { declaredLines } from "../../records";
import { savedSaveFiles } from "../../saves";

// the save the signing key's player uploaded, for their game to load: only they can get it
export default defineHandler(async (event) => {
  const { key } = await signed(event);
  const found = await player(key);
  const files = found && (await savedSaveFiles(found.id, await declaredLines(key)));
  if (!files) throw HTTPError.status(404);
  return new Response(files, { headers: { "content-type": "application/octet-stream" } });
});

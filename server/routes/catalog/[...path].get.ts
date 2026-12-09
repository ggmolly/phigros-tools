import { defineHandler, getRouterParam } from "nitro/h3";
import { serving } from "../../files";
import { MODS_DIR } from "../../mods";
import { queueCatalog } from "../../queue";

const ASK = 60_000; // ms between two asks of this process, the worker throttles too
let asked = 0;
const serve = serving(MODS_DIR);

// the files of the Phigros++ mod catalog, under their own path so /mods stays the page: registry.txt and its .sig
// (mod/scripts/registry.sh), index.json and each mod's <owner>/<name>/poster.jpg and clip.mp4 (server/mods.ts)
// reading the index asks the worker to follow the repos again
export default defineHandler((event) => {
  if (getRouterParam(event, "path") === "index.json" && Date.now() - asked > ASK) {
    asked = Date.now();
    void queueCatalog();
  }
  return serve(event);
});

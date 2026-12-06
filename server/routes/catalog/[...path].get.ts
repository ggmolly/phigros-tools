import { serving } from "../../files";
import { MODS_DIR } from "../../mods";

// the files of the Phigros++ mod catalog, under their own path so /mods stays the page: registry.txt and its .sig
// (mod/scripts/registry.sh), index.json and each mod's <owner>/<name>/poster.jpg and clip.mp4 (server/mods.ts)
export default serving(MODS_DIR);

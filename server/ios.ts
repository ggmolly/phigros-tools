import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { unpack } from "../src/ipa";
import { opened, versionNumber } from "../src/release";
import { download, github, replaceFile } from "./mods";

// GitHub sends release files without CORS headers, so the worker keeps the latest here once its signature is
// checked. the Phigros++ page checks it again: it never trusts this copy
export const IOS_DIR = "./data/ios";
const RELEASES = "https://github.com/ggmolly/PhigrosPlusPlus/releases/";
const CAP = 32 * 1024 * 1024;

async function keep(file: string, release: string) {
  const { data } = await download(`${release}phigrospp.ios`, CAP);
  const { discord } = unpack(await opened(data));
  // the Discord SDK the pack names by its sha256, which its release carries, is kept first: the patcher fetches it
  // as soon as it reads the pack
  const sdk = `${IOS_DIR}/discord/${discord}.dylib`;
  if (discord && !existsSync(sdk)) {
    const { data: library } = await download(`${release}libdiscord_partner_sdk.dylib`, CAP);
    if (createHash("sha256").update(library).digest("hex") !== discord)
      throw new Error(`the Discord SDK of ${release} isn't the one its pack names`);
    mkdirSync(dirname(sdk), { recursive: true });
    replaceFile(sdk, library);
  }
  // an unchanged file keeps its date, which is how browsers know theirs is still good
  if (existsSync(file) && readFileSync(file).equals(data)) return;
  mkdirSync(dirname(file), { recursive: true });
  replaceFile(file, data);
}

// the Stable channel's is GitHub's latest release, the Beta one's the highest version among the newest, as the game
// and the installer pick them
export async function refreshIos() {
  const releases: { tag_name: string }[] = JSON.parse(
    await github("ggmolly/PhigrosPlusPlus/releases?per_page=10"),
  );
  const newest = releases
    .map(({ tag_name }) => tag_name)
    .reduce((a, b) => (versionNumber(b.slice(1)) > versionNumber(a.slice(1)) ? b : a));
  await keep(`${IOS_DIR}/phigrospp.ios`, `${RELEASES}latest/download/`);
  await keep(`${IOS_DIR}/beta/phigrospp.ios`, `${RELEASES}download/${newest}/`);
}

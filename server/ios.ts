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

interface Release {
  tag_name: string;
  prerelease: boolean;
  draft: boolean;
  assets: { name: string; digest: string | null }[];
}

const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

async function keep(file: string, { tag_name, assets }: Release) {
  // an unchanged file keeps its date, which is how browsers know theirs is still good
  const pack = assets.find(({ name }) => name === "phigrospp.ios");
  if (existsSync(file) && pack?.digest === `sha256:${sha256(readFileSync(file))}`) return;
  const release = `${RELEASES}download/${tag_name}/`;
  const { data } = await download(`${release}phigrospp.ios`, CAP);
  const { discord } = unpack(await opened(data));
  // the Discord SDK the pack names by its sha256, which its release carries, is kept first: the patcher fetches it
  // as soon as it reads the pack
  const sdk = `${IOS_DIR}/discord/${discord}.dylib`;
  if (discord && !existsSync(sdk)) {
    const { data: library } = await download(`${release}libdiscord_partner_sdk.dylib`, CAP);
    if (sha256(library) !== discord)
      throw new Error(`the Discord SDK of ${release} isn't the one its pack names`);
    mkdirSync(dirname(sdk), { recursive: true });
    replaceFile(sdk, library);
  }
  mkdirSync(dirname(file), { recursive: true });
  replaceFile(file, data);
}

const highest = (releases: Release[]) =>
  releases.reduce((a, b) =>
    versionNumber(b.tag_name.slice(1)) > versionNumber(a.tag_name.slice(1)) ? b : a,
  );

// the Stable channel's is the highest release, the Beta one's the highest among prereleases too, as the game and the
// installer pick them. GitHub's latest/download redirect lags behind a release just published, so it isn't used
export async function refreshIos() {
  const releases: Release[] = JSON.parse(
    await github("ggmolly/PhigrosPlusPlus/releases?per_page=10"),
  );
  const published = releases.filter(({ draft }) => !draft);
  const stable = published.filter(({ prerelease }) => !prerelease);
  // after ten betas in a row the stable one is off the page, and already kept
  if (stable.length) await keep(`${IOS_DIR}/phigrospp.ios`, highest(stable));
  await keep(`${IOS_DIR}/beta/phigrospp.ios`, highest(published));
}

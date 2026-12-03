import { versionNumber } from "../src/release";
import type { Note } from "../src/releases";
import built from "../src/releases.json";
import { cached } from "./cache";
import { IOS_DIR } from "./ios";

// the release notes of Phigros++ and of the site: releases/*.md, built into src/releases.json and public/releases/
// (scripts/build-releases.ts). the feed and the pages read them through /api/releases, the game too for what an
// update brings (mod/phigrospp/lua/update.lua), and the worker posts each one to Discord once (server/discord.ts)
/** The latest release of Phigros++, read in the header of what the worker keeps of it (server/ios.ts). */
export const latest = cached(
  async () => {
    const file = Bun.file(`${IOS_DIR}/phigrospp.ios`);
    // "phigros++ ios <format> <version>" behind the 64 bytes of its signature
    const header = (await file.exists()) ? await file.slice(64, 192).text() : "";
    return header.split("\n")[0]!.split(" ")[3] ?? null;
  },
  { always: true },
);

/** The notes to read, newest first: one written ahead for a release of Phigros++ waits for that release. */
export async function notes() {
  const version = await latest();
  return (built as Note[]).filter(
    ({ phigrospp }) => !phigrospp || !version || versionNumber(phigrospp) <= versionNumber(version),
  );
}

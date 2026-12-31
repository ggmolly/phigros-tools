import { versionNumber } from "../src/release";
import type { Note } from "../src/releases";
import built from "../src/releases.json";
import { topics } from "../src/topics";
import { cached, whenChanged } from "./cache";
import { IOS_DIR } from "./ios";

// release notes: see the README's Release notes section
// a Phigros++ version is read from the header of the file the worker keeps (server/ios.ts)
async function kept(folder: string) {
  const file = Bun.file(`${folder}/phigrospp.ios`);
  // "phigros++ ios <format> <version>" behind the 64 bytes of its signature
  const header = (await file.exists()) ? await file.slice(64, 192).text() : "";
  return header.split("\n")[0]!.split(" ")[3] ?? null;
}
export const latest = cached(() => kept(IOS_DIR), { always: true });
// the Beta channel's, which is a stable release when that's the highest
export const latestBeta = () => kept(`${IOS_DIR}/beta`);
whenChanged(topics.releases, () => latest.clear());

export const isBeta = (note: Note) => note.phigrospp?.includes("-beta.") === true;

// a note written ahead for a Phigros++ release waits for that release, on the Beta channel for a beta's
export async function notes() {
  const version = await latestBeta();
  return (built as Note[]).filter(
    ({ phigrospp }) => !phigrospp || !version || versionNumber(phigrospp) <= versionNumber(version),
  );
}

import { versionNumber } from "../src/release";
import type { Note } from "../src/releases";
import built from "../src/releases.json";
import { topics } from "../src/topics";
import { cached, whenChanged } from "./cache";
import { IOS_DIR } from "./ios";

// release notes: see the README's Release notes section
// the latest Phigros++ release is read from the header of the file the worker keeps (server/ios.ts)
export const latest = cached(
  async () => {
    const file = Bun.file(`${IOS_DIR}/phigrospp.ios`);
    // "phigros++ ios <format> <version>" behind the 64 bytes of its signature
    const header = (await file.exists()) ? await file.slice(64, 192).text() : "";
    return header.split("\n")[0]!.split(" ")[3] ?? null;
  },
  { always: true },
);
whenChanged(topics.releases, () => latest.clear());

// a note written ahead for a Phigros++ release waits for that release
export async function notes() {
  const version = await latest();
  return (built as Note[]).filter(
    ({ phigrospp }) => !phigrospp || !version || versionNumber(phigrospp) <= versionNumber(version),
  );
}

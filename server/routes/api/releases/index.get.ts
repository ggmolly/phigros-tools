import { defineHandler, getQuery } from "nitro/h3";
import { versionNumber } from "../../../../src/release";
import type { Releases } from "../../../../src/releases";
import { isBeta, latest, notes } from "../../../releases";

// the release notes without what they say, newest first. ?after=<version> is what the game asks: the notes of the
// releases of Phigros++ after that one, whole, with the betas' for `channel=beta`. 1.15.0-beta.1 doesn't say it, but
// only a game on a beta, or offered one, asks after the latest release
export default defineHandler(async (event): Promise<Releases> => {
  const [version, all] = await Promise.all([latest(), notes()]);
  const { after, channel } = getQuery(event);
  const from = versionNumber(String(after));
  const betas = channel === "beta" || !version || from >= versionNumber(version);
  return {
    version,
    notes: after
      ? all.filter(
          (note) =>
            note.phigrospp && (betas || !isBeta(note)) && versionNumber(note.phigrospp) > from,
        )
      : all.map(({ blocks, ...release }) => release),
  };
});

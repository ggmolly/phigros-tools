/*
 * What tells one error from another, for /admin (components/admin/errors.tsx) and the posts of new ones
 * (server/discord.ts): the same error on two devices is one, and whether it came back after it was said fixed.
 */

// the same error on two devices differs by the folders its files are in and by the ids in it: they're one
export const shape = (text: string) =>
  text
    .replace(/(^|[\s'"(])(?:\/[^\s/:'"]+){2,}\//g, "$1…/")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}/gi, "…");

export const newer = (version: string, than: string) =>
  version.localeCompare(than, "en", { numeric: true }) > 0;

/**
 * Whether an error said fixed is back, seen in `version` at `at`: after a release of Phigros++, a later one has it.
 * after a build of the site, another one has it since.
 */
export const isBack = (
  source: string,
  mark: { version: string; at: number },
  version: string,
  at: number,
) => (source === "game" ? newer(version, mark.version) : version !== mark.version && at > mark.at);

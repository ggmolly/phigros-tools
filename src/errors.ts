// drops what differs for the same error on two devices: the folders of its files and the ids in it
export const shape = (text: string) =>
  text
    .replace(/(^|[\s'"(])(?:\/[^\s/:'"]+){2,}\//g, "$1…/")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}/gi, "…");

export const newer = (version: string, than: string) =>
  version.localeCompare(than, "en", { numeric: true }) > 0;

// a Phigros++ error is back when a later release has it, a site error when another build has it after the fix
export const isBack = (
  source: string,
  mark: { version: string; at: number },
  version: string,
  at: number,
) => (source === "game" ? newer(version, mark.version) : version !== mark.version && at > mark.at);

import { chartDataFile, gameFile, onGame } from "./game";
import { LEVELS, type LevelName } from "./modules";

export interface CatalogSong {
  id: string;
  title: string;
  artist: string;
  // pinyin or romaji of the title and artist, for search
  romanized?: string[];
  illustrator?: string;
  chapter: string;
  constants: (number | null)[];
  charters: (string | null)[];
  // outside the game's ranked lists (the tutorial's Introduction): played and ranked, never in RKS
  unranked?: true;
}

// a song of the Phigros++ custom chapters (data/chapters, see server/game.ts): listed and previewed, never in RKS. its
// charts rank like fan charts (server/fancharts.ts)
export interface CustomSong {
  title: string;
  artist: string;
  illustrator: string;
  chapter: string;
  // its chapter's code, the url of its folder (cover.jpg, music.webm, <LEVEL>.phc and the site's files of
  // scripts/chapter-site.ts) and the version of the site's files
  code: string;
  folder: string;
  version: string;
  // the chapter's levels, whole numbers since the game shows no constant for them
  constants: (number | null)[];
  charters: (string | null)[];
  // the charter of its SP chart, the April Fools level that has no number
  sp?: string;
  // the leaderboard of each level's chart (`boardOf` in server/game.ts)
  boards: Record<string, string>;
}

export const isCustom = (song: CatalogSong | CustomSong): song is CustomSong => "folder" in song;

// the plates of the official custom chapters (the game's old reworked charts, songs it removed, its April Fools
// charts), which name their chapter. any other is Custom
const BADGES: Record<string, string> = {
  Nostalgia: "Nostalgia",
  Removed: "Removed",
  AprilFools: "Fools",
};
export const customBadge = (song: CustomSong) => BADGES[song.code] ?? "Custom";

// what names a song in chartStats, accents and ChartRow: its id, or a custom song's folder
export const songKey = (song: CatalogSong | CustomSong) => (isCustom(song) ? song.folder : song.id);

export const songOfKey = (key: string) =>
  catalogSong(key) ?? customSongs.find((song) => song.folder === key);

// one of the site's files of a custom song: thumb.avif or cover.avif
export const customFile = (song: CustomSong, name: string) =>
  `${song.folder}${name}?v=${song.version}`;

// the url of the folder of a file of a custom chapter, by its path in data/chapters
export const chapterFolder = (path: string) =>
  `/chapters/${path.split("/").slice(0, -1).map(encodeURIComponent).join("/")}/`;

// a custom song by the id its charts have on their leaderboards: their path in data/chapters
export const customOfChart = (chart: string) =>
  customSongs.find((song) => song.folder === chapterFolder(chart));

// a song's cover: the list's thumbnail or the page's 1024w AVIF
export function songCover(song: CatalogSong | CustomSong, size: "thumb" | "full") {
  const [custom, game] = {
    thumb: ["thumb.avif", ".thumb.avif"],
    full: ["cover.avif", ".avif"],
  }[size];
  return isCustom(song)
    ? customFile(song, custom!)
    : gameFile(`/covers/${encodeURIComponent(song.id)}${game}`);
}

export const chartFile = (song: CatalogSong | CustomSong, level: string) =>
  isCustom(song) ? `${song.folder}${level}.phc` : chartDataFile(song.id, level);

// the link preview of a chart (server/routes/og/chart and og/custom)
export const songCard = (song: CatalogSong | CustomSong, level: string) =>
  isCustom(song)
    ? `/og/custom/${song.code}/${encodeURIComponent(customParams(song).song)}/${level}.png`
    : `/og/chart/${encodeURIComponent(song.id)}/${level}.png`;

export const songPath = (song: CatalogSong | CustomSong) =>
  isCustom(song)
    ? `/charts/custom/${song.code}/${encodeURIComponent(chapterSlug(song.title))}`
    : `/charts/${encodeURIComponent(song.id)}`;

// the levels a custom chapter may have, which its songs' stats follow (server/game.ts)
export const CUSTOM_LEVELS = [...LEVELS, "SP"] as const;

export const customLevels = (song: CustomSong): string[] =>
  CUSTOM_LEVELS.filter((_, index) =>
    index < LEVELS.length ? song.constants[index] != null : !!song.sp,
  );

// the route of a custom song's page
export const customParams = (song: CustomSong) => ({
  chapter: song.code,
  song: chapterSlug(song.title),
});

export const customSong = (chapter: string, slug: string) =>
  customSongs.find((song) => song.code === chapter && chapterSlug(song.title) === slug);

// catalog.json, made by scripts/build-catalog.ts
export interface CatalogFile {
  manifest: { gameVersion: number; sourceRevision: string };
  aliases: Record<string, string>;
  // labels from before a rename (like the Chinese subtitles of builds ≤ 154), mapped to today's
  chapterAliases?: Record<string, string>;
  songs: CatalogSong[];
}

export let catalogManifest: CatalogFile["manifest"];
export let catalogRevision: string;
export let catalogSongs: CatalogSong[];
export let catalogChapters: string[];
export let catalogChartTotals: number[];
export let catalogTotal: number;
export let customSongs: CustomSong[];
export let customChapters: string[];
let aliases: Record<string, string>;
let songs: Map<string, CatalogSong>;
let chapterAliases: Record<string, string>;
// a chapter's label and its old ones, so search still finds it by an old name
let chapterSearch: Map<string, string>;

// what caches made from the catalog are keyed by
export const revisionOf = (manifest: CatalogFile["manifest"]) =>
  `${manifest.gameVersion}-${manifest.sourceRevision.slice(0, 8)}`;

onGame(({ catalog, customs }) => {
  catalogManifest = catalog.manifest;
  catalogRevision = revisionOf(catalog.manifest);
  catalogSongs = catalog.songs;
  catalogChartTotals = LEVELS.map(
    (_, level) =>
      catalogSongs.filter((song) => !song.unranked && song.constants[level] !== null).length,
  );
  catalogTotal = catalogChartTotals.reduce((a, b) => a + b);
  catalogChapters = [...new Set(catalogSongs.map((song) => song.chapter))].sort();
  aliases = catalog.aliases;
  songs = new Map(catalog.songs.map((song) => [song.id, song]));
  chapterAliases = catalog.chapterAliases ?? {};
  chapterSearch = new Map();
  for (const [old, label] of Object.entries(chapterAliases))
    chapterSearch.set(label, `${chapterSearch.get(label) ?? label} ${old}`);
  customSongs = customs;
  customChapters = [...new Set(customs.map((song) => song.chapter))];
});

export function canonicalChapter(label: string): string {
  return chapterAliases[label] ?? label;
}

// UC Browser throws "Icu error" on some text, which then stays as it is
const normalize = (text: string, form: string) => {
  try {
    return text.normalize(form);
  } catch {
    return text;
  }
};

// Latin letters lose their accents, other scripts keep their marks
export const unaccented = (text: string) =>
  normalize(text, "NFKD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1");

// "Chapter EX-Immaculée Sekai" is chapter-ex-immaculee-sekai
export const chapterSlug = (label: string) =>
  normalize(unaccented(label), "NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

export const chapterPath = (label: string) =>
  `/charts/chapters/${encodeURIComponent(chapterSlug(label))}`;

export const chapterOfSlug = (slug: string) =>
  [...catalogChapters, ...customChapters].find((label) => chapterSlug(label) === slug);

export function chapterSearchText(label: string): string {
  return chapterSearch.get(label) ?? label;
}

// by code point, case aside: browsers' collations disagree on CJK, so localeCompare would break hydration
export function compareText(a: string, b: string): number {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}

// lowercase without accents, spaces or punctuation, so "Jiang Mitiao" matches "jiangmitiao"
// fields stay apart so a query can't match across two of them
export function searchFold(...fields: (string | undefined)[]): string {
  return fields
    .filter(Boolean)
    .map((field) =>
      unaccented(field!)
        .toLocaleLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, ""),
    )
    .join(" ");
}

export function canonicalSongId(id: string): string {
  return aliases[id] ?? id;
}

// the game's song ids end in .0, the catalog's don't
export const gameSongId = (id: string) => canonicalSongId(id.replace(/\.0$/, ""));

export function catalogSong(id: string): CatalogSong | undefined {
  return songs.get(canonicalSongId(id));
}

export const constantOf = (song: CatalogSong, level: string) =>
  song.constants[LEVELS.indexOf(level as LevelName)];

export const songLevels = (id: string) =>
  LEVELS.filter((_, index) => catalogSong(id)?.constants[index] != null);

export const isLevel = (level: string): level is LevelName => LEVELS.includes(level as LevelName);

export function catalogCompatible(gameVersion?: number): boolean {
  return gameVersion === undefined || gameVersion === catalogManifest.gameVersion;
}

export function unknownSongIds(ids: string[]): string[] {
  return [...new Set(ids.filter((id) => !catalogSong(id)))].sort();
}

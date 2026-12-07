import { statSync } from "node:fs";
import { defineHandler } from "nitro/h3";
import {
  catalogChapters,
  catalogSongs,
  chapterPath,
  customChapters,
  customSongs,
  songPath,
} from "../../src/catalog";
import { sitemap, sitemapEntry } from "../../src/seo";
import { GAME_DIR } from "../game";
import { notes } from "../releases";

// the tool's own tabs are noindex (src/routes/_tool.*.tsx), catalog pages are English only (englishOnlyMeta
// in src/seo.ts), the mods have their own sitemap and the roadmap's ideas are what players wrote, never listed
export default defineHandler(async () => {
  const day = statSync(`${GAME_DIR}/catalog.json`).mtime.toISOString().slice(0, 10);
  const released = await notes();
  const entries = [
    ...[
      "/",
      "/start",
      "/cloud-save",
      "/phigrospp",
      "/charts",
      "/leaderboard",
      "/rooms",
      "/rks",
      "/roadmap",
      "/roadmap/bugs",
    ].map((path) => sitemapEntry(path, day)),
    sitemapEntry("/charts/constants", day, true),
    ...[...catalogChapters, ...customChapters].map((chapter) =>
      sitemapEntry(chapterPath(chapter), day, true),
    ),
    ...[...catalogSongs, ...customSongs].map((song) => sitemapEntry(songPath(song), day, true)),
    ...released.slice(0, 1).map((note) => sitemapEntry("/releases", note.date)),
    ...released.map((note) => sitemapEntry(`/releases/${note.slug}`, note.date)),
  ];
  return sitemap(entries);
});

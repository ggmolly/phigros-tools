import { createServerFn } from "@tanstack/react-start";
import { serverFetch } from "nitro/app";
import type { Block, Media } from "./mods";
import { CARDS } from "./plays";
import { releaseTag } from "./release";
import { SITE } from "./seo";

// its media are under /releases/ (scripts/build-releases.ts)
export interface Release {
  slug: string;
  title: string;
  // yyyy-mm-dd
  date: string;
  // none for a note about the site
  phigrospp?: string;
  // the app itself changed: it comes with the Phigros++ Installer, or by patching the game again on iOS
  // any other release updates from inside the game
  installer?: true;
  // its text up to its first heading
  summary: string;
  shown?: Media;
}

export interface Note extends Release {
  blocks: Block[];
}

export interface Releases {
  version: string | null;
  notes: Release[];
}

export const releaseImage = (release: Release) => ({
  url: `${SITE}/og/releases/${release.slug}.jpg`,
  ...CARDS.replay,
  alt: `${release.title}, ${releaseTag(release)}`,
});

const EMPTY: Releases = { version: null, notes: [] };

export const getReleases = createServerFn({ method: "GET" }).handler(async () => {
  const response = await serverFetch("/api/releases");
  return response.ok ? ((await response.json()) as Releases) : EMPTY;
});

export const getVersion = createServerFn({ method: "GET" }).handler(
  async () => (await getReleases()).version,
);

export const getRelease = createServerFn({ method: "GET" })
  .validator((slug: string) => slug)
  .handler(async ({ data: slug }) => {
    const [{ notes }, response] = await Promise.all([
      getReleases(),
      serverFetch(`/api/releases/${encodeURIComponent(slug)}`),
    ]);
    if (!response.ok) return null;
    const at = notes.findIndex((note) => note.slug === slug);
    return {
      note: (await response.json()) as Note,
      newer: notes[at - 1] ?? null,
      older: notes[at + 1] ?? null,
    };
  });

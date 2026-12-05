import { useEffect, useState } from "react";
import { catalogSong } from "../catalog";
import { useT } from "../i18n";
import { useSave } from "../save-context";
import type { Credential } from "../store";
import { SongGallery } from "./song-table";

/** The signed-in profile's favourite songs while a page shows them, and what stars one (src/favourites.ts). */
function useFavourites(credential: Credential) {
  const { fail } = useSave();
  const [songs, setSongs] = useState<string[]>();
  const signer = credential.signer!;
  // biome-ignore lint/correctness/useExhaustiveDependencies: reads again per profile, not per render (fail and the signer are that profile's).
  useEffect(() => {
    void import("../favourites").then((api) => api.listFavourites(signer)).then(setSongs, fail);
  }, [credential.playerId]);
  const star = (song: string, on: boolean) => {
    // shown at once, then as the server has it: a refusal puts the star back as it was
    setSongs((list) => (on ? [song, ...(list ?? [])] : list?.filter((id) => id !== song)));
    void import("../favourites")
      .then((api) => api.starSong(signer, song, on))
      .then(setSongs, (error) => {
        setSongs((list) => (on ? list?.filter((id) => id !== song) : [song, ...(list ?? [])]));
        fail(error);
      });
  };
  return { songs, star };
}

const Star = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="star-icon">
    <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" />
  </svg>
);

/** On a song's page: stars it for the signed-in profile, or takes its star away. */
export function FavouriteStar({ credential, song }: { credential: Credential; song: string }) {
  const t = useT();
  const { songs, star } = useFavourites(credential);
  if (!songs) return null;
  const on = songs.includes(song);
  return (
    <button
      type="button"
      className="btn btn-ghost star-button"
      aria-pressed={on}
      onClick={() => star(song, !on)}
    >
      <Star />
      {on ? t.favourites.starred : t.favourites.star}
    </button>
  );
}

/** The signed-in profile's favourite songs, the last starred first, each with its star to take it away. */
export function FavouritesPanel({ credential }: { credential: Credential }) {
  const t = useT();
  const { songs, star } = useFavourites(credential);
  // a song the site doesn't know yet (starred in a newer game) waits until it does
  const known = songs?.flatMap((id) => catalogSong(id) ?? []);
  return (
    <section className="panel" aria-labelledby="favourites-heading">
      <div className="panel-head">
        <h2 id="favourites-heading" className="panel-title">
          {t.tabs.favourites}
        </h2>
      </div>
      {known?.length === 0 && <p className="meta">{t.favourites.empty}</p>}
      {known && (
        <SongGallery
          songs={known}
          label={t.tabs.favourites}
          captions
          action={(song) => (
            <button
              type="button"
              className="gallery-star"
              aria-pressed="true"
              aria-label={t.favourites.unstar(song.title)}
              title={t.favourites.unstar(song.title)}
              onClick={() => star(song.id, false)}
            >
              <Star />
            </button>
          )}
        />
      )}
    </section>
  );
}

import { useState } from "react";
import { useT } from "../i18n";
import { useLiveData } from "../live";
import { useSave } from "../save-context";
import type { Credential } from "../store";
import { topics } from "../topics";

export function useFavourites(credential: Credential | undefined) {
  const { fail } = useSave();
  const signer = credential?.signer;
  const live = useLiveData<string[] | undefined>(
    credential && {
      path: "/api/favourites",
      topics: [topics.favourites(credential.playerId)],
    },
    undefined,
  );
  // a change shows until the server pushes the list again (a push makes `base` stale) or refuses it
  const [local, setLocal] = useState<{ base: typeof live; songs: string[] }>();
  const songs = local && local.base === live ? local.songs : live;
  const star = (song: string, on: boolean) => {
    if (!signer) return;
    setLocal((now) => {
      const list = (now && now.base === live ? now.songs : live) ?? [];
      return { base: live, songs: on ? [song, ...list] : list.filter((id) => id !== song) };
    });
    void import("../favourites")
      .then((api) => api.starSong(signer, song, on))
      .then(
        (answer) => setLocal({ base: live, songs: answer }),
        (error) => {
          setLocal((now) => {
            if (!now) return now;
            const { songs: list } = now;
            return { ...now, songs: on ? list.filter((id) => id !== song) : [song, ...list] };
          });
          fail(error);
        },
      );
  };
  return { songs, star };
}

export const STAR =
  "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z";

const Star = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="star-icon">
    <path d={STAR} />
  </svg>
);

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

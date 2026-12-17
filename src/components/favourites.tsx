import { Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { catalogSong } from "../catalog";
import { useFormat, useT } from "../i18n";
import { useLiveData } from "../live";
import type { PlayerProfile } from "../plays";
import { useSave } from "../save-context";
import type { Credential } from "../store";
import { topics } from "../topics";
import { Arrow } from "./arrow";
import { Switch } from "./primitives";
import { GalleryCard, SongTable } from "./song-table";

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

const SHOWN = 12; // a profile shows the last starred, its favourites page all of them

export function FavouritesPanel({
  player,
  songs,
  all,
  table,
  children,
}: {
  player: string;
  songs: string[];
  all?: boolean;
  table?: boolean;
  children?: ReactNode;
}) {
  const t = useT();
  const format = useFormat();
  // a game newer than the site, or a fan chart, has songs the site doesn't know
  const known = songs.flatMap((id) => catalogSong(id) ?? []);
  const count = format.number(known.length);
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">{t.favourites.filter}</h2>
        <span className="panel-count">{count}</span>
        {!all && known.length > 0 && (
          <Link to="/players/$id/favourites" params={{ id: player }} className="btn btn-ghost">
            {t.favourites.all} <Arrow />
          </Link>
        )}
        {children}
      </div>
      {!known.length ? (
        <p className="meta">{t.favourites.empty}</p>
      ) : table ? (
        <SongTable songs={known} caption={count} />
      ) : (
        <ul className="gallery">
          {(all ? known : known.slice(0, SHOWN)).map((song) => (
            <li key={song.id}>
              <GalleryCard song={song} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// the player's own, with the switch showing them to others or not
export function OwnFavourites({
  credential,
  profile,
}: {
  credential: Credential;
  profile: PlayerProfile;
}) {
  const t = useT();
  const { fail } = useSave();
  const { songs } = useFavourites(credential);
  // a change shows until the profile comes back with it
  const [local, setLocal] = useState<{ base: PlayerProfile; shown: boolean }>();
  const shown = local?.base === profile ? local.shown : profile.favourites !== null;
  const { signer } = credential;
  if (!songs || !signer) return null;
  const show = (on: boolean) => {
    setLocal({ base: profile, shown: on });
    void import("../favourites")
      .then((api) => api.hideFavourites(signer, !on))
      .catch((error) => {
        setLocal(undefined);
        fail(error);
      });
  };
  return (
    <FavouritesPanel player={profile.player.id} songs={songs}>
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the Switch inside is a button, a label passes its clicks to it */}
      <label className="switch-field">
        {t.favourites.show}
        <Switch checked={shown} label={t.favourites.show} onChange={show} />
      </label>
    </FavouritesPanel>
  );
}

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

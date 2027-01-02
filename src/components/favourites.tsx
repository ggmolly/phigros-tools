import { Empty, FieldLabel, Setting, Star, Switch, ToggleButton } from "judgeline";
import { type ReactNode, useState } from "react";
import { catalogSong } from "../catalog";
import { useFormat, useT } from "../i18n";
import { useLiveData } from "../live";
import type { PlayerProfile } from "../plays";
import { useSave } from "../save-context";
import { topics } from "../topics";
import { ToMore } from "./links";
import { Section } from "./primitives";
import { SongGallery, SongTable } from "./song-table";

export function useFavourites() {
  const { account, credential, home, fail } = useSave();
  const signer = credential?.signer;
  const live = useLiveData<string[] | undefined>(
    !!account && { path: "/api/favourites", topics: [topics.favourites(account)] },
    home?.favourites,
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

const SHOWN = 12; // a profile shows the last starred, its favorites page all of them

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
    <Section
      title={t.favourites.filter}
      note={count}
      end={
        <>
          {!all && known.length > 0 && (
            <ToMore to="/players/$id/favourites" params={{ id: player }}>
              {t.favourites.all}
            </ToMore>
          )}
          {children}
        </>
      }
    >
      {!known.length ? (
        <Empty>{t.favourites.empty}</Empty>
      ) : table ? (
        <SongTable songs={known} caption={count} />
      ) : (
        <SongGallery songs={all ? known : known.slice(0, SHOWN)} />
      )}
    </Section>
  );
}

// the player's own, with the switch showing them to others or not
export function OwnFavourites({ profile }: { profile: PlayerProfile }) {
  const t = useT();
  const { credential, fail } = useSave();
  const { songs } = useFavourites();
  // a change shows until the profile comes back with it
  const [local, setLocal] = useState<{ base: PlayerProfile; shown: boolean }>();
  const shown = local?.base === profile ? local.shown : profile.favourites !== null;
  if (!songs) return null;
  const show = (on: boolean) => {
    // the key is read from storage a moment after the page renders
    const signer = credential?.signer;
    if (!signer) return;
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
      <Setting className="gap-x-3">
        <FieldLabel className="text-base">{t.favourites.show}</FieldLabel>
        <Switch checked={shown} onChange={(event) => show(event.target.checked)} />
      </Setting>
    </FavouritesPanel>
  );
}

export function FavouriteStar({ song }: { song: string }) {
  const t = useT();
  const { songs, star } = useFavourites();
  if (!songs) return null;
  const on = songs.includes(song);
  return (
    <ToggleButton
      pressed={on}
      className="inline-flex min-h-10 items-center gap-2 px-6 text-base text-white"
      onClick={() => star(song, !on)}
    >
      <Star className={on ? "size-5 fill-current" : "size-5"} />
      {on ? t.favourites.starred : t.favourites.star}
    </ToggleButton>
  );
}

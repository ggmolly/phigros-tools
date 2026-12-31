import { useDebouncedCallback } from "@tanstack/react-pacer/debouncer";
import { type NavigateOptions, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  catalogSongs,
  customBadge,
  customParams,
  customSongs,
  isCustom,
  songCover,
  songKey,
} from "../catalog";
import { useT } from "../i18n";
import { playerRankingPath } from "../leaderboard";
import { everyMod, type Listing, MODS_PATH, type Mod } from "../mods";
import { type PlayerName, type PlayerRanking, tagNumber, tagOf } from "../plays";
import { DOCS } from "../seo";
import { Palette, type Pick, rank } from "./palette";
import { avatarUrl } from "./primitives";

// more are never read, the next letter typed narrows them
const SHOWN = 30;

type Found = Omit<Pick, "run"> & { names: string[]; to: NavigateOptions | string };

/** Ctrl+K and the header's magnifier: any song, page, mod or player by its name */
export default function Jump({
  tabs,
  onClose,
}: {
  tabs: { to: NavigateOptions["to"]; label: string }[];
  onClose: () => void;
}) {
  const t = useT();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [mods, setMods] = useState<Mod[]>([]);
  const [players, setPlayers] = useState<PlayerName[]>([]);
  useEffect(() => {
    void fetch(MODS_PATH)
      .then((response) => response.json())
      .then((listing: Listing) => setMods(everyMod(listing)));
  }, []);
  const findPlayers = useDebouncedCallback(
    (name: string) =>
      void fetch(playerRankingPath(1, name, false))
        .then((response) => response.json())
        .then((found: PlayerRanking) => setPlayers(found.players.map(({ player }) => player))),
    { wait: 200 },
  );
  const page = (label: string, to: Found["to"]): Found => ({
    id: `page ${label}`,
    label,
    names: [label],
    to,
  });
  const pages = [
    ...tabs.map(({ to, label }) => page(label, { to })),
    page(t.constants.title, { to: "/charts/constants" }),
    page(t.rks.title, { to: "/rks" }),
    page(t.rebuild.title, { to: "/rebuild" }),
    page(t.cloudSave.title, { to: "/cloud-save" }),
    page(t.releasesPage.title, { to: "/releases" }),
    page(t.roadmap.title, { to: "/roadmap" }),
    page(t.footer.docs, DOCS),
  ];
  const songs = (): Found[] =>
    [...catalogSongs, ...customSongs].map((song) => ({
      id: `song ${songKey(song)}`,
      label: song.title,
      note: isCustom(song) ? `${customBadge(song)} · ${song.artist}` : song.artist,
      image: songCover(song, "thumb"),
      names: [song.title, song.artist, ...(isCustom(song) ? [] : (song.romanized ?? []))],
      to: isCustom(song)
        ? { to: "/charts/custom/$chapter/$song", params: customParams(song) }
        : { to: "/charts/$id", params: { id: song.id } },
    }));
  const rest = (): Found[] => [
    ...mods.map(({ repo, name, author }) => {
      const [owner, mod] = repo.split("/") as [string, string];
      return {
        id: `mod ${repo}`,
        label: name,
        note: author,
        names: [name, author],
        to: { to: "/mods/$owner/$name", params: { owner, name: mod } } as const,
      };
    }),
    ...players.map((player) => ({
      id: `player ${player.id}`,
      label: player.name,
      note: `#${tagNumber(player.number)}`,
      image: avatarUrl(player.avatar),
      names: [tagOf(player)],
      to: { to: "/players/$id", params: { id: player.id } } as const,
    })),
  ];
  const found = query.trim()
    ? rank([...pages, ...songs(), ...rest()], query, (item) => item.names).slice(0, SHOWN)
    : pages;
  return (
    <Palette
      label={t.jump.label}
      placeholder={t.jump.placeholder}
      none={t.jump.none}
      query={query}
      onQuery={(typed) => {
        setQuery(typed);
        if (typed.trim()) findPlayers(typed.trim());
      }}
      picks={found.map(({ names, to, ...pick }) => ({
        ...pick,
        run: () => (typeof to === "string" ? location.assign(to) : void navigate(to)),
      }))}
      onClose={onClose}
    />
  );
}

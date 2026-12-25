import { createFileRoute, notFound } from "@tanstack/react-router";
import { customSong } from "../catalog";
import { getSongDetails } from "../chartStats";
import { chartOf, playHead, SongPlay } from "../components/song-play";
import { headT } from "../seo";
import { PlaySearch } from "../share";

export const Route = createFileRoute("/charts/custom/$chapter/$song_/play/$level")({
  validateSearch: PlaySearch,
  loader: ({ params }) => {
    const song = customSong(params.chapter, params.song);
    if (!song || !chartOf(song, params.level, null)) throw notFound();
    return getSongDetails({ data: song.folder });
  },
  head: ({ params, loaderData, match }) => {
    const { locale, t } = headT(match);
    const song = customSong(params.chapter, params.song);
    return playHead(song, params.level, loaderData, match.search.t, locale, t);
  },
  component: PlayPage,
});

function PlayPage() {
  const { chapter, song, level } = Route.useParams();
  const { t } = Route.useSearch();
  return <SongPlay song={customSong(chapter, song)!} level={level} startAt={t} />;
}

import { createFileRoute, notFound } from "@tanstack/react-router";
import { catalogSong } from "../catalog";
import { getSongDetails } from "../chartStats";
import { chartOf, playHead, SongPlay } from "../components/song-play";
import { headT } from "../seo";
import { PlaySearch } from "../share";

export const Route = createFileRoute("/charts/$id_/play/$level")({
  validateSearch: PlaySearch,
  loader: ({ params }) => {
    if (!chartOf(catalogSong(params.id), params.level, null)) throw notFound();
    return getSongDetails({ data: params.id });
  },
  head: ({ params, loaderData, match }) => {
    const { locale, t } = headT(match);
    const song = catalogSong(params.id);
    return playHead(song, params.level, loaderData, match.search.t, locale, t);
  },
  component: PlayPage,
});

function PlayPage() {
  const { id, level } = Route.useParams();
  const { t } = Route.useSearch();
  return <SongPlay song={catalogSong(id)!} level={level} startAt={t} />;
}

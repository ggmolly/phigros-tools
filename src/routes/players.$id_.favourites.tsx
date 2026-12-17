import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import * as v from "valibot";
import { catalogSong } from "../catalog";
import { BackLink } from "../components/arrow";
import { Page } from "../components/chrome";
import { FavouritesPanel } from "../components/favourites";
import { ViewToggle } from "../components/song-table";
import { useLiveData } from "../live";
import { CARDS, getProfile, type PlayerProfile, profilePath, tagOf } from "../plays";
import { headT, pageHead, SITE } from "../seo";
import { topics } from "../topics";

// their link previews show the bot's /favorites card (server/cards/favourites.tsx)
export const Route = createFileRoute("/players/$id_/favourites")({
  validateSearch: v.object({
    view: v.fallback(v.optional(v.literal("gallery")), undefined),
  }),
  loader: async ({ params }) => {
    const profile = await getProfile({ data: params.id });
    if (!profile?.favourites) throw notFound();
    return profile;
  },
  head: ({ params, loaderData: profile, match }) => {
    const { locale, t } = headT(match);
    if (!profile?.favourites) return {};
    const title = t.favourites.title(tagOf(profile.player));
    const songs = profile.favourites;
    return pageHead({
      title,
      description: songs
        .slice(0, 10)
        .map((song) => catalogSong(song)!.title)
        .join(" · "),
      path: `/players/${params.id}/favourites`,
      locale,
      themeColor: profile.themeColor,
      image: songs.length
        ? {
            url: `${SITE}/og/favourites/${params.id}.png?v=${songs.length}-${encodeURIComponent(songs[0]!)}`,
            ...CARDS.player,
            alt: title,
          }
        : undefined,
      noindex: true,
    });
  },
  component: FavouritesPage,
});

function FavouritesPage() {
  const { id } = Route.useParams();
  const { view } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const profile = useLiveData(
    { path: profilePath(id), topics: [topics.player(id)] },
    Route.useLoaderData(),
    (raw: PlayerProfile, current) => ({ ...raw, themeColor: current.themeColor }),
  );
  return (
    <Page>
      <div className="chart-player-bar">
        <BackLink to="/players/$id" params={{ id }}>
          {tagOf(profile.player)}
        </BackLink>
      </div>
      <FavouritesPanel player={id} songs={profile.favourites ?? []} all table={!view}>
        <ViewToggle
          gallery={!!view}
          onChange={(gallery) =>
            void navigate({ search: { view: gallery ? "gallery" : undefined }, replace: true })
          }
        />
      </FavouritesPanel>
    </Page>
  );
}

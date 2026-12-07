import { createFileRoute, notFound } from "@tanstack/react-router";
import { catalogSongs, customSong, customSongs } from "../catalog";
import { getSongDetails } from "../chartStats";
import {
  ChartGlance,
  ChartStatsPanel,
  chartsOf,
  SongBreadcrumb,
  SongHero,
  SongNotFound,
  songHead,
} from "../components/chart-overview";
import { Page } from "../components/chrome";
import { related, SongLinks, SongPager } from "../components/song-table";
import { useT } from "../i18n";
import { headT } from "../seo";

// a song of a Phigros++ custom chapter, as the game's songs have but without records or leaderboards: its plays
// stay in the game
export const Route = createFileRoute("/charts/custom/$chapter/$song")({
  loader: ({ params }) => {
    const song = customSong(params.chapter, params.song);
    if (!song) throw notFound();
    return getSongDetails({ data: song.folder });
  },
  head: ({ params, loaderData, match }) => {
    const { locale, t } = headT(match);
    return songHead(customSong(params.chapter, params.song), loaderData, locale, t);
  },
  notFoundComponent: SongNotFound,
  component: CustomSongPage,
});

function CustomSongPage() {
  const params = Route.useParams();
  const song = customSong(params.chapter, params.song)!; // the loader 404s unknown songs
  const { stats } = Route.useLoaderData();
  const t = useT();
  const charts = chartsOf(song, stats);
  return (
    <Page>
      <SongBreadcrumb song={song} />
      <div className="song-layout">
        <div className="song-main">
          <SongHero song={song} />
          <SongLinks
            heading={t.song.moreFrom(song.chapter)}
            songs={related(song, customSongs, (other) => other.chapter === song.chapter)}
          />
          <SongLinks
            heading={t.song.moreBy(song.artist)}
            songs={related(
              song,
              [...catalogSongs, ...customSongs],
              (other) => other.artist === song.artist,
            )}
          />
        </div>
        <div className="song-side">
          <section className="song-scroll" aria-label={t.song.scrollLabel}>
            <section className="panel records-cta">
              <div>
                <h2 className="panel-title">{t.song.yourRecords}</h2>
                <p className="meta">{t.song.customRecords}</p>
              </div>
            </section>
            <ChartGlance song={song} charts={charts} />
            <ChartStatsPanel charts={charts} />
          </section>
          {/* outside the scroll area so it stays in place from one song to the next */}
          <SongPager song={song} songs={customSongs} />
        </div>
      </div>
    </Page>
  );
}

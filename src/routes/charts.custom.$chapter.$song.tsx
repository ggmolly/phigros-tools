import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { catalogSongs, customLevels, customSong, customSongs } from "../catalog";
import { getCurves, getSongDetails } from "../chartStats";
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
import { TopPlays } from "../components/plays";
import { related, SongLinks, SongPager } from "../components/song-table";
import { fanPlaysPath } from "../fancharts";
import { useT } from "../i18n";
import { getFanPlays } from "../leaderboard";
import { useLiveEach } from "../live";
import { headT } from "../seo";
import { topics } from "../topics";

// a song of a Phigros++ custom chapter, as the game's songs have but without records: its charts rank like fan
// charts, on leaderboards of their own (server/fancharts.ts)
export const Route = createFileRoute("/charts/custom/$chapter/$song")({
  loader: async ({ params }) => {
    const song = customSong(params.chapter, params.song);
    if (!song) throw notFound();
    const levels = customLevels(song);
    const [details, curves, ...boards] = await Promise.all([
      getSongDetails({ data: song.folder }),
      getCurves({ data: song.folder }),
      ...levels.map((level) =>
        getFanPlays({ data: { id: song.boards[level]!, page: 1, modded: false } }),
      ),
    ]);
    return { ...details, curves, boards };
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
  const { stats, curves, boards } = Route.useLoaderData();
  const t = useT();
  const charts = chartsOf(song, stats);
  const levels = customLevels(song);
  const live = useLiveEach(
    levels.map((level) => ({
      path: fanPlaysPath(song.boards[level]!, 1, false),
      topics: [topics.fan(song.boards[level]!)],
    })),
    boards,
  );
  // a board nobody played has no leaderboard yet
  const tops = levels.flatMap((level, index) => {
    const { chart, plays } = live[index]!;
    return chart ? [{ level, plays: plays.slice(0, 1) }] : [];
  });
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
            <ChartGlance song={song} charts={charts} curves={curves} />
            <ChartStatsPanel charts={charts} />
            <TopPlays
              tops={tops}
              link={(level, children, className) => (
                <Link
                  to="/leaderboard/fan/$id"
                  params={{ id: song.boards[level]! }}
                  className={className}
                >
                  {children}
                </Link>
              )}
            />
          </section>
          {/* outside the scroll area so it stays in place from one song to the next */}
          <SongPager song={song} songs={customSongs} />
        </div>
      </div>
    </Page>
  );
}

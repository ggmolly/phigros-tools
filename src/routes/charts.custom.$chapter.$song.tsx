import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { catalogSongs, customSong, customSongs } from "../catalog";
import { getCustomStats } from "../chartStats";
import { ChartGlance, ChartStatsPanel, chartsOf } from "../components/chart-overview";
import { Page } from "../components/chrome";
import { Difficulty } from "../components/primitives";
import { related, SongLinks, SongPager } from "../components/song-table";
import { useT } from "../i18n";
import { headT, pageMeta } from "../seo";

// a song of a Phigros++ custom chapter, like the game's songs have but without records or leaderboards: its plays
// stay in the game
export const Route = createFileRoute("/charts/custom/$chapter/$song")({
  loader: ({ params }) => {
    const song = customSong(params.chapter, params.song);
    if (!song) throw notFound();
    return getCustomStats({ data: song.folder });
  },
  head: ({ params, match }) => {
    const { locale, t } = headT(match);
    const song = customSong(params.chapter, params.song);
    return {
      meta: pageMeta({
        title: song ? `${song.title} — ${song.artist}` : t.seo.songNotFound,
        description: song
          ? t.seo.songIntro(song.title, song.artist, song.chapter)
          : t.seo.songNotFoundDescription,
        path: `/charts/custom/${params.chapter}/${encodeURIComponent(params.song)}`,
        locale,
      }),
    };
  },
  component: CustomSongPage,
});

function CustomSongPage() {
  const params = Route.useParams();
  const song = customSong(params.chapter, params.song)!; // the loader 404s unknown songs
  const stats = Route.useLoaderData();
  const t = useT();
  const charts = chartsOf(song, stats);
  return (
    <Page>
      <p className="meta breadcrumb">
        <Link to="/charts">{t.tabs.charts}</Link> /{" "}
        <Link to="/charts" search={{ chapter: song.chapter }}>
          {song.chapter}
        </Link>{" "}
        / {song.title}
      </p>
      <div className="song-layout">
        <div className="song-main">
          <section className="panel song-detail">
            <div className="song-detail-media">
              <img
                src={`${song.folder}cover.jpg`}
                width={1024}
                height={540}
                alt={t.seo.coverAltBy(song.title, song.illustrator)}
                decoding="async"
                fetchPriority="high"
              />
            </div>
            <div className="song-detail-body">
              <h1 className="panel-title">{song.title}</h1>
              <p className="meta">
                <Link to="/charts" search={{ q: song.artist }} className="artist-link">
                  {song.artist}
                </Link>{" "}
                · <Difficulty level="Custom" /> {song.chapter}
              </p>
              <p className="meta">{t.song.illustratedBy(song.illustrator)}</p>
            </div>
          </section>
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
          <SongPager song={song} songs={customSongs} />
        </div>
      </div>
    </Page>
  );
}

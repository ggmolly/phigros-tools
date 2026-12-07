import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import {
  type CatalogSong,
  canonicalSongId,
  catalogSong,
  catalogSongs,
  songLevels,
} from "../catalog";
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
import { FavouriteStar } from "../components/favourites";
import { PlayCells, PlayHeadings, PlaysFrom } from "../components/plays";
import { Difficulty, Rank, score7, TableHead } from "../components/primitives";
import { related, SongLinks, SongPager } from "../components/song-table";
import { useT } from "../i18n";
import { calculateRanking } from "../metrics";
import { LEVELS, type LevelName } from "../modules";
import { getChartPlays, type Play } from "../plays";
import { useSave } from "../save-context";
import { headT } from "../seo";

const TOP_PLAYS = 1;

export const Route = createFileRoute("/charts/$id")({
  loader: async ({ params }) => {
    const song = catalogSong(params.id);
    if (!song) throw notFound(); // a real 404, not a 200 "not found" page
    const [details, ...rankings] = await Promise.all([
      getSongDetails({ data: params.id }),
      ...songLevels(song.id).map((level) =>
        getChartPlays({ data: { song: song.id, level, page: 1, board: 0 } }),
      ),
    ]);
    const tops = songLevels(song.id).map((level, index) => ({
      level,
      plays: rankings[index]!.plays.slice(0, TOP_PLAYS),
    }));
    return { ...details, tops };
  },
  head: ({ params, loaderData, match }) => {
    const { locale, t } = headT(match);
    return songHead(catalogSong(params.id), loaderData, locale, t);
  },
  notFoundComponent: SongNotFound,
  component: SongPage,
});

function YourRecords({ song }: { song: CatalogSong }) {
  const { loaded } = useSave();
  const t = useT();
  if (!loaded)
    return (
      <section className="panel records-cta">
        <div>
          <h2 className="panel-title">{t.song.yourRecords}</h2>
          <p className="meta">{t.song.recordsCta}</p>
        </div>
        <Link to="/phigrospp" className="btn">
          {t.ppp.get}
        </Link>
      </section>
    );
  const ranking = calculateRanking(loaded.document);
  const bestIndex = new Map(ranking.best.map((chart, index) => [chart.key, index + 1]));
  const records = ranking.charts.filter((chart) => canonicalSongId(chart.songId) === song.id);
  const columns = [
    t.song.difficulty,
    t.song.constant,
    t.song.score,
    t.song.acc,
    t.song.rank,
    "RKS",
  ];
  return (
    <section className="panel your-records">
      <div className="panel-head">
        <h2 className="panel-title">{t.song.yourRecords}</h2>
      </div>
      <div className="chart-stats-scroll">
        <table className="song-diff-table">
          <TableHead names={columns} />
          <tbody>
            {LEVELS.map((level, levelIndex) => {
              if (song.constants[levelIndex] == null) return null;
              const record = records.find((chart) => chart.levelIndex === levelIndex);
              const best = record && bestIndex.get(record.key);
              return (
                <tr key={level}>
                  <td>
                    <Difficulty level={level} />
                  </td>
                  <td className="num">{song.constants[levelIndex]!.toFixed(1)}</td>
                  {record ? (
                    <>
                      <td className="num record-score">{score7(record.score)}</td>
                      <td className="num">{record.accuracy.toFixed(2)}%</td>
                      <td>
                        <Rank score={record.score} fc={record.fc} />
                      </td>
                      <td className="num">
                        {record.rks.toFixed(2)}
                        {best && <span className="meta"> · {t.song.best(best)}</span>}
                      </td>
                    </>
                  ) : (
                    <td className="meta" colSpan={4}>
                      {t.song.notPlayed}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TopPlays({ id, tops }: { id: string; tops: { level: LevelName; plays: Play[] }[] }) {
  const t = useT();
  // a song nobody played yet says so, with the way to be its first
  if (!tops.some(({ plays }) => plays.length))
    return (
      <section className="panel">
        <h2 className="panel-title">{t.tabs.leaderboard}</h2>
        <p className="meta">{t.song.noPlays}</p>
        <PlaysFrom />
      </section>
    );
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">{t.song.topPlays}</h2>
      </div>
      <p className="meta">
        {t.song.fullLeaderboards}{" "}
        {tops.map(({ level }, index) => (
          <span key={level}>
            {index > 0 && " · "}
            <Link to="/charts/$id/plays/$level" params={{ id, level }} className="text-link">
              {level}
            </Link>
          </span>
        ))}
      </p>
      <PlaysFrom />
      <div className="chart-stats-scroll">
        <table className="song-diff-table">
          <PlayHeadings before={[t.song.difficulty]} />
          <tbody>
            {tops.flatMap(({ level, plays }) =>
              plays.map((play) => (
                <tr key={play.id + level}>
                  <td>
                    <Link to="/charts/$id/plays/$level" params={{ id, level }}>
                      <Difficulty level={level} />
                    </Link>
                  </td>
                  <PlayCells play={play} />
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SongPage() {
  const { id } = Route.useParams();
  const song = catalogSong(id)!; // the loader 404s unknown IDs
  const { stats, tops } = Route.useLoaderData();
  const charts = chartsOf(song, stats);
  const { loaded, credential } = useSave();
  const t = useT();
  return (
    <Page>
      <SongBreadcrumb song={song} />
      <div className="song-layout">
        <div className="song-main">
          <SongHero song={song}>
            {credential && (
              <FavouriteStar key={credential.playerId} credential={credential} song={song.id} />
            )}
          </SongHero>
          <SongLinks
            heading={t.song.moreFrom(song.chapter)}
            songs={related(song, catalogSongs, (other) => other.chapter === song.chapter)}
          />
          <SongLinks
            heading={t.song.moreBy(song.artist)}
            songs={related(song, catalogSongs, (other) => other.artist === song.artist)}
          />
        </div>
        <div className="song-side">
          <section className="song-scroll" aria-label={t.song.scrollLabel}>
            {loaded && <YourRecords song={song} />}
            <ChartGlance song={song} charts={charts} />
            <ChartStatsPanel charts={charts} />
            <TopPlays id={song.id} tops={tops} />
            {!loaded && <YourRecords song={song} />}
          </section>
          {/* outside the scroll area so it stays in place from one song to the next */}
          <SongPager song={song} songs={catalogSongs} />
        </div>
      </div>
    </Page>
  );
}

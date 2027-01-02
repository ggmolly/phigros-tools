import { createFileRoute, notFound } from "@tanstack/react-router";
import { Table, TableCell, TableRow } from "judgeline";
import {
  type CatalogSong,
  canonicalSongId,
  catalogSong,
  catalogSongs,
  songLevels,
} from "../catalog";
import { getCurves, getSongDetails } from "../chartStats";
import {
  ChartGlance,
  ChartStatsPanel,
  ChartsBreadcrumb,
  chartsOf,
  SongColumns,
  SongHero,
  SongNotFound,
  songHead,
} from "../components/chart-overview";
import { Page } from "../components/chrome";
import { FavouriteStar } from "../components/favourites";
import { ToButton, ToText } from "../components/links";
import { TopPlays } from "../components/plays";
import { Difficulty, Rank, Scroll, Section, score7, TableHead } from "../components/primitives";
import { related, SongLinks, SongPager } from "../components/song-table";
import { useT } from "../i18n";
import { getChartPlays } from "../leaderboard";
import { useLiveEach } from "../live";
import { calculateRanking } from "../metrics";
import { LEVELS } from "../modules";
import { type ChartPlays, chartPlaysPath } from "../plays";
import { useSave } from "../save-context";
import { headT } from "../seo";
import { topics } from "../topics";

type Tops = { level: string; plays: ChartPlays["plays"] }[];

const TOP_PLAYS = 1;

export const Route = createFileRoute("/charts/$id")({
  loader: async ({ params }) => {
    const song = catalogSong(params.id);
    if (!song) throw notFound(); // a real 404, not a 200 "not found" page
    const [details, curves, ...rankings] = await Promise.all([
      getSongDetails({ data: params.id }),
      getCurves({ data: song.id }),
      ...songLevels(song.id).map((level) =>
        getChartPlays({ data: { song: song.id, level, page: 1, board: 0 } }),
      ),
    ]);
    const tops = songLevels(song.id).map((level, index) => ({
      level,
      plays: rankings[index]!.plays.slice(0, TOP_PLAYS),
    }));
    return { ...details, curves, tops };
  },
  head: ({ params, loaderData, match }) => {
    const { locale, t } = headT(match);
    return songHead(catalogSong(params.id), loaderData, locale, t);
  },
  notFoundComponent: SongNotFound,
  component: SongPage,
});

function YourRecords({ song }: { song: CatalogSong }) {
  const { records: played } = useSave();
  const t = useT();
  if (!played)
    return (
      <Section title={t.song.yourRecords} className="shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <p className="max-w-3xl flex-1 basis-80 text-dim">{t.song.recordsCta}</p>
          <ToButton to="/phigrospp" className="mx-1">
            {t.ppp.get}
          </ToButton>
        </div>
      </Section>
    );
  const ranking = calculateRanking(played);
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
    <Section title={t.song.yourRecords} className="shrink-0">
      <Scroll aria-label={t.song.yourRecords} className="overflow-auto px-6">
        <Table className="min-w-max">
          <TableHead names={columns} />
          <tbody>
            {LEVELS.map((level, levelIndex) => {
              if (song.constants[levelIndex] == null) return null;
              const record = records.find((chart) => chart.levelIndex === levelIndex);
              const best = record && bestIndex.get(record.key);
              return (
                <TableRow key={level}>
                  <TableCell>
                    <Difficulty level={level} />
                  </TableCell>
                  <TableCell>{song.constants[levelIndex]!.toFixed(1)}</TableCell>
                  {record ? (
                    <>
                      <TableCell className="tracking-wider">{score7(record.score)}</TableCell>
                      <TableCell>{record.accuracy.toFixed(2)}%</TableCell>
                      <TableCell>
                        <Rank score={record.score} fc={record.fc} />
                      </TableCell>
                      <TableCell>
                        {record.rks.toFixed(2)}
                        {best && <span className="text-dim"> · {t.song.best(best)}</span>}
                      </TableCell>
                    </>
                  ) : (
                    <TableCell className="text-dim" colSpan={4}>
                      {t.song.notPlayed}
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </tbody>
        </Table>
      </Scroll>
    </Section>
  );
}

function SongTops({ song, tops }: { song: CatalogSong; tops: Tops }) {
  const live = useLiveEach(
    tops.map(({ level }) => ({
      path: chartPlaysPath(song.id, level, 1, 0),
      topics: [topics.chart(song.id, level)],
    })),
    tops,
    (raw: ChartPlays, current) => ({ ...current, plays: raw.plays.slice(0, TOP_PLAYS) }),
  );
  return (
    <TopPlays
      tops={live}
      link={(level, children) => (
        <ToText to="/charts/$id/plays/$level" params={{ id: song.id, level }}>
          {children}
        </ToText>
      )}
    />
  );
}

function SongPage() {
  const { id } = Route.useParams();
  const song = catalogSong(id)!; // the loader 404s unknown IDs
  const { stats, curves, tops } = Route.useLoaderData();
  const charts = chartsOf(song, stats);
  const { records, account } = useSave();
  const t = useT();
  return (
    <Page>
      <ChartsBreadcrumb chapter={song.chapter} title={song.title} />
      <SongColumns
        song={
          <>
            <SongHero song={song}>
              {account && <FavouriteStar key={account} song={song.id} />}
            </SongHero>
            <SongLinks
              heading={t.song.moreFrom(song.chapter)}
              songs={related(song, catalogSongs, (other) => other.chapter === song.chapter)}
            />
            <SongLinks
              heading={t.song.moreBy(song.artist)}
              songs={related(song, catalogSongs, (other) => other.artist === song.artist)}
            />
          </>
        }
        // outside the scroll area so it stays in place from one song to the next
        end={<SongPager song={song} songs={catalogSongs} />}
      >
        {records && <YourRecords song={song} />}
        <ChartGlance song={song} charts={charts} curves={curves} />
        <ChartStatsPanel charts={charts} />
        <SongTops song={song} tops={tops} />
        {!records && <YourRecords song={song} />}
      </SongColumns>
    </Page>
  );
}

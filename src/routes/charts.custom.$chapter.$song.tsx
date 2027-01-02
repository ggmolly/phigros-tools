import { createFileRoute, notFound } from "@tanstack/react-router";
import { catalogSongs, customLevels, customSong, customSongs } from "../catalog";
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
import { ToText } from "../components/links";
import { TopPlays } from "../components/plays";
import { Note, Section } from "../components/primitives";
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
      <ChartsBreadcrumb chapter={song.chapter} title={song.title} />
      <SongColumns
        song={
          <>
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
          </>
        }
        // outside the scroll area so it stays in place from one song to the next
        end={<SongPager song={song} songs={customSongs} />}
      >
        <Section title={t.song.yourRecords} className="shrink-0">
          <Note>{t.song.customRecords}</Note>
        </Section>
        <ChartGlance song={song} charts={charts} curves={curves} />
        <ChartStatsPanel charts={charts} />
        <TopPlays
          tops={tops}
          link={(level, children) => (
            <ToText to="/leaderboard/fan/$id" params={{ id: song.boards[level]! }}>
              {children}
            </ToText>
          )}
        />
      </SongColumns>
    </Page>
  );
}

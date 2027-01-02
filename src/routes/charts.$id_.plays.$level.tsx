import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowRight, Empty } from "judgeline";
import { catalogSong, isLevel, songLevels } from "../catalog";
import { Page } from "../components/chrome";
import { ToBack } from "../components/links";
import {
  ChartHead,
  Pager,
  PlaysFrom,
  PlaysTable,
  RankingSearch,
  rankedText,
  ScopeSwitch,
} from "../components/plays";
import { Difficulty, Note, Section } from "../components/primitives";
import { gameFile } from "../game";
import { useT } from "../i18n";
import { getChartPlays } from "../leaderboard";
import { useLiveData } from "../live";
import { LEVELS, type LevelName } from "../modules";
import { boardOf, CARDS, chartPlaysPath, PLAYS_PAGE } from "../plays";
import { headT, pageHead, SITE } from "../seo";
import { topics } from "../topics";

export const Route = createFileRoute("/charts/$id_/plays/$level")({
  validateSearch: RankingSearch,
  loaderDeps: ({ search }) => ({ page: search.page ?? 1, board: boardOf(search) }),
  loader: ({ params, deps }) => {
    if (!isLevel(params.level) || !songLevels(params.id).includes(params.level)) throw notFound();
    return getChartPlays({
      data: { song: catalogSong(params.id)!.id, level: params.level, ...deps },
    });
  },
  // the ranking changes all the time, so it stays out of search results
  head: ({ params, loaderData, match }) => {
    const { locale, t } = headT(match);
    const song = catalogSong(params.id);
    const path = `/charts/${encodeURIComponent(params.id)}/plays/${params.level}`;
    const title = song ? `${song.title} (${params.level}) · ${t.song.plays}` : t.song.plays;
    return pageHead({
      title,
      description: [song?.artist, rankedText(loaderData?.plays ?? []) || t.song.noPlays]
        .filter(Boolean)
        .join(" · "),
      path,
      locale,
      image: song && {
        url: `${SITE}/og/plays/${encodeURIComponent(song.id)}/${params.level}.png`,
        ...CARDS.replay,
        alt: title,
      },
      noindex: true,
    });
  },
  component: PlaysPage,
});

function PlaysPage() {
  const params = Route.useParams();
  const { page, board } = Route.useLoaderDeps();
  // the other levels and the way back keep the board, the leaderboard has none for modifiers
  const kept = { verified: board === 1 || undefined, mods: board === 2 || undefined };
  const t = useT();
  const song = catalogSong(params.id)!; // the loader 404s unknown songs and levels
  const level = params.level as LevelName;
  const chart = useLiveData(
    { path: chartPlaysPath(song.id, level, page, board), topics: [topics.chart(song.id, level)] },
    Route.useLoaderData(),
  );
  const pages = Math.ceil(chart.count / PLAYS_PAGE);
  const constant = song.constants[LEVELS.indexOf(level)] ?? 0;
  return (
    <Page>
      <ChartHead
        back={
          <ToBack to="/leaderboard" search={{ verified: kept.verified }}>
            {t.tabs.leaderboard}
          </ToBack>
        }
        image={gameFile(`/covers/${song.id}.thumb.avif`)}
        title={
          <Link to="/charts/$id" params={{ id: song.id }} className="hover:text-glow">
            {song.title} <ArrowRight className="inline size-5 opacity-60" />
          </Link>
        }
        note={`${song.artist} · ${level} ${constant.toFixed(1)}`}
      >
        <div className="flex">
          {songLevels(song.id).map((name) => (
            <Link
              key={name}
              to="/charts/$id/plays/$level"
              params={{ id: song.id, level: name }}
              search={kept}
              aria-current={name === level ? "page" : undefined}
              className="px-0.5 py-1 opacity-45 hover:opacity-100 current:opacity-100"
            >
              <Difficulty level={name} className="min-h-9 min-w-14 text-base" />
            </Link>
          ))}
        </div>
      </ChartHead>
      <Section title={t.song.plays} end={<ScopeSwitch board={board} boards={[0, 1, 2]} />}>
        <Note className="mb-3">
          <PlaysFrom />
        </Note>
        <PlaysTable plays={chart.plays} />
        {!chart.count && <Empty>{t.song.noPlays}</Empty>}
        <Pager page={page} pages={pages} />
      </Section>
    </Page>
  );
}

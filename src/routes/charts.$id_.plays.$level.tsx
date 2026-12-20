import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { catalogSong, isLevel, songLevels } from "../catalog";
import { BackLink } from "../components/arrow";
import { Page } from "../components/chrome";
import {
  Pager,
  PlaysFrom,
  PlaysTable,
  RankingSearch,
  ScopeSwitch,
  SongHeading,
} from "../components/plays";
import { Difficulty } from "../components/primitives";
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
  head: ({ params, match }) => {
    const { locale, t } = headT(match);
    const song = catalogSong(params.id);
    const path = `/charts/${encodeURIComponent(params.id)}/plays/${params.level}`;
    const title = song ? `${song.title} (${params.level}) · ${t.song.plays}` : t.song.plays;
    return pageHead({
      title,
      description: title,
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
      <div className="chart-player-bar">
        <BackLink to="/leaderboard" search={{ verified: kept.verified }}>
          {t.tabs.leaderboard}
        </BackLink>
        <SongHeading song={song}>
          <p className="meta">
            {song.artist} · {level} {constant.toFixed(1)}
          </p>
        </SongHeading>
        <span className="chart-player-levels">
          {songLevels(song.id).map((name) => (
            <Link
              key={name}
              to="/charts/$id/plays/$level"
              params={{ id: song.id, level: name }}
              search={kept}
              aria-current={name === level ? "page" : undefined}
            >
              <Difficulty level={name} />
            </Link>
          ))}
        </span>
      </div>
      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">{t.song.plays}</h2>
          <ScopeSwitch board={board} boards={[0, 1, 2]} />
        </div>
        <PlaysFrom />
        <PlaysTable plays={chart.plays} />
        {!chart.count && <p className="meta">{t.song.noPlays}</p>}
        <Pager page={page} pages={pages} />
      </section>
    </Page>
  );
}

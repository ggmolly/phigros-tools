import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { catalogSong, isLevel, songLevels } from "../catalog";
import { Arrow } from "../components/arrow";
import { SiteHeader } from "../components/chrome";
import {
  Pager,
  PlayCells,
  PlayHeadings,
  PlaysFrom,
  RankingSearch,
  ScopeSwitch,
  SongHeading,
} from "../components/plays";
import { Difficulty } from "../components/primitives";
import { useFormat, useT } from "../i18n";
import { useLiveReload } from "../live";
import { LEVELS, type LevelName } from "../modules";
import { boardOf, CARDS, getChartPlays, PLAYS_PAGE } from "../plays";
import { headT, pageLinks, pageMeta, SITE } from "../seo";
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
    return {
      meta: [
        ...pageMeta({
          title,
          description: title,
          path,
          locale,
          image: song && {
            url: `${SITE}/og/plays/${encodeURIComponent(song.id)}/${params.level}.jpg`,
            ...CARDS.replay,
            alt: title,
          },
        }),
        { name: "robots", content: "noindex" },
      ],
      links: pageLinks(path, locale),
    };
  },
  component: PlaysPage,
});

function PlaysPage() {
  const params = Route.useParams();
  const { page, board } = Route.useLoaderDeps();
  // the other levels and the way back keep the board, the leaderboard has none for modifiers
  const kept = { verified: board === 1 || undefined, mods: board === 2 || undefined };
  const chart = Route.useLoaderData();
  const t = useT();
  const format = useFormat();
  const song = catalogSong(params.id)!; // the loader 404s unknown songs and levels
  const level = params.level as LevelName;
  const pages = Math.ceil(chart.count / PLAYS_PAGE);
  const constant = song.constants[LEVELS.indexOf(level)] ?? 0;
  useLiveReload([topics.chart(song.id, level)]);
  return (
    <>
      <SiteHeader />
      <main className="app-shell">
        <div className="chart-player-bar">
          <Link to="/leaderboard" search={{ verified: kept.verified }} className="btn btn-ghost">
            <span className="chart-player-back">
              <Arrow />
            </span>
            {t.tabs.leaderboard}
          </Link>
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
            <ScopeSwitch board={board} modifiers />
          </div>
          <PlaysFrom />
          <div className="chart-stats-scroll">
            <table className="song-diff-table plays-table">
              <PlayHeadings after={[t.song.played, ""]} />
              <tbody>
                {chart.plays.map((play) => (
                  <tr key={play.id}>
                    <PlayCells play={play} />
                    <td className="meta">{play.date ? format.date(play.date) : "-"}</td>
                    <td className="play-watch">
                      {play.replay && (
                        <Link
                          to="/replays/$id"
                          params={{ id: play.replay }}
                          className="link-button"
                        >
                          {t.song.watch}
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!chart.count && <p className="meta">{t.song.noPlays}</p>}
          <Pager page={page} pages={pages} />
        </section>
      </main>
    </>
  );
}

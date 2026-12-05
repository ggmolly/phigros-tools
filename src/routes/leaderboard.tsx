import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useState } from "react";
import * as v from "valibot";
import { catalogSong, searchFold } from "../catalog";
import { Page } from "../components/chrome";
import { ChartLink, PlaysFrom, RankingSearch, ScopeSwitch } from "../components/plays";
import { Difficulty, TableHead } from "../components/primitives";
import { useFormat, useT } from "../i18n";
import { getChartCounts } from "../plays";
import { headT, pageHead } from "../seo";

// the chart list stays loaded while the players' search and pages change (leaderboard.index.tsx)
// the server counts them once a minute (server/replays.ts), so they're cached as long
export const Route = createFileRoute("/leaderboard")({
  validateSearch: v.object({
    ...RankingSearch.entries,
    q: v.fallback(v.optional(v.string()), undefined),
  }),
  loaderDeps: ({ search }) => ({ verified: search.verified ?? false }),
  loader: ({ deps }) => getChartCounts({ data: deps.verified }),
  staleTime: 60_000,
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return pageHead({
      title: t.tabs.leaderboard,
      description: t.leaderboard.description,
      path: "/leaderboard",
      locale,
    });
  },
  component: LeaderboardPage,
});

function Charts() {
  const { verified = false } = Route.useSearch();
  const charts = Route.useLoaderData();
  const t = useT();
  const format = useFormat();
  const [query, setQuery] = useState("");
  const folded = searchFold(query);
  const shown = charts.flatMap((chart) => {
    const song = catalogSong(chart.song);
    return song &&
      searchFold(song.title, song.artist, song.illustrator, song.chapter).includes(folded)
      ? [{ ...chart, song }]
      : [];
  });
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">{t.tabs.charts}</h2>
        <ScopeSwitch board={verified ? 1 : 0} />
        <input
          className="field search-field"
          type="search"
          placeholder={t.charts.searchPlaceholder}
          aria-label={t.charts.searchLabel}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="chart-stats-scroll">
        <table className="song-diff-table">
          <TableHead names={[t.song.difficulty, t.charts.song, t.leaderboard.players]} />
          <tbody>
            {shown.map((chart) => (
              <tr key={`${chart.song.id}:${chart.level}`}>
                <td>
                  <Difficulty level={chart.level} />
                </td>
                <td>
                  <ChartLink song={chart.song.id} level={chart.level} verified={verified} />
                </td>
                <td className="num">{format.number(chart.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!charts.length && <p className="meta">{t.leaderboard.noCharts}</p>}
      {charts.length > 0 && !shown.length && <p className="meta">{t.charts.empty}</p>}
    </section>
  );
}

function LeaderboardPage() {
  const t = useT();
  return (
    <Page>
      <div className="leaderboard-head">
        <div>
          <h1>{t.tabs.leaderboard}</h1>
          <PlaysFrom />
        </div>
      </div>
      <div className="leaderboard-layout">
        <Outlet />
        <Charts />
      </div>
    </Page>
  );
}

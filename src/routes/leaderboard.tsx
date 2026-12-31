import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useDeferredValue, useState } from "react";
import * as v from "valibot";
import { catalogSong, searchFold } from "../catalog";
import { Arrow } from "../components/arrow";
import { Page } from "../components/chrome";
import {
  ChartLink,
  FanLink,
  Pager,
  PlaysFrom,
  RankingSearch,
  ScopeSwitch,
} from "../components/plays";
import { Difficulty, Group, TableHead } from "../components/primitives";
import { FANS_PAGE, type FanCharts, fanChartsPath, fanWorth, getFanCharts } from "../fancharts";
import { useFormat, useT } from "../i18n";
import { useLiveData } from "../live";
import { type ChartCount, chartCountsPath, getChartCounts } from "../plays";
import { headT, pageHead } from "../seo";
import { topics } from "../topics";

// the chart list stays loaded while the players' search and pages change (leaderboard.index.tsx)
// the server counts them once a minute (server/replays.ts), so they're cached as long
// `fan` lists the fan charts instead (server/fancharts.ts), searched (`fq`) and paged (`fpage`) by the server
export const Route = createFileRoute("/leaderboard")({
  validateSearch: v.object({
    ...RankingSearch.entries,
    q: v.fallback(v.optional(v.string()), undefined),
    fan: v.fallback(v.optional(v.boolean()), undefined),
    fq: v.fallback(v.optional(v.string()), undefined),
    fpage: RankingSearch.entries.page,
    // the hardest fan charts first
    fsort: v.fallback(v.optional(v.literal("worth")), undefined),
    // the players by points (leaderboard.index.tsx)
    by: v.fallback(v.optional(v.literal("points")), undefined),
  }),
  loaderDeps: ({ search }) => ({
    verified: search.verified ?? false,
    fan: search.fan ?? false,
    fq: search.fq ?? "",
    fpage: search.fpage ?? 1,
    hardest: search.fsort === "worth",
  }),
  loader: async ({ deps }): Promise<{ charts: ChartCount[] } | { fans: FanCharts }> =>
    deps.fan
      ? {
          fans: await getFanCharts({
            data: { q: deps.fq, page: deps.fpage, hardest: deps.hardest },
          }),
        }
      : { charts: await getChartCounts({ data: deps.verified }) },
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

// the game's own charts or the fan charts
function Kind({ fan }: { fan: boolean }) {
  const t = useT();
  return (
    <Group label={t.tabs.charts}>
      {[t.leaderboard.official, t.leaderboard.fanCharts].map((label, option) => (
        <Link
          key={label}
          to="."
          resetScroll={false}
          search={(search) => ({
            ...search,
            fan: option === 1 || undefined,
            fq: undefined,
            fpage: undefined,
          })}
          className="seg-option"
          // the router would mark both as the current page, they only differ by their search
          activeOptions={{ exact: true }}
          aria-current={fan === (option === 1) || undefined}
        >
          {label}
        </Link>
      ))}
    </Group>
  );
}

// the fan charts most played first, or the hardest
function Order({ hardest }: { hardest: boolean }) {
  const t = useT();
  return (
    <Group label={t.leaderboard.worth}>
      {[t.leaderboard.mostPlayed, t.leaderboard.hardest].map((label, option) => (
        <Link
          key={label}
          to="."
          resetScroll={false}
          search={(search) => ({
            ...search,
            fsort: option === 1 ? ("worth" as const) : undefined,
            fpage: undefined,
          })}
          className="seg-option"
          activeOptions={{ exact: true }}
          aria-current={hardest === (option === 1) || undefined}
        >
          {label}
        </Link>
      ))}
    </Group>
  );
}

function Fans({ fans }: { fans: FanCharts }) {
  const { fq, fpage, hardest } = Route.useLoaderDeps();
  const navigate = useNavigate({ from: Route.fullPath });
  const t = useT();
  const format = useFormat();
  return (
    <section className="panel" id="charts">
      <div className="panel-head">
        <h2 className="panel-title">{t.tabs.charts}</h2>
        <Kind fan />
        <Order hardest={hardest} />
        {/* uncontrolled, the search only changes once its page loaded and would undo what's being typed */}
        <input
          className="field search-field"
          type="search"
          placeholder={t.leaderboard.searchFan}
          aria-label={t.leaderboard.searchFan}
          defaultValue={fq}
          onChange={(event) =>
            navigate({
              search: (search) => ({
                ...search,
                fq: event.target.value || undefined,
                fpage: undefined,
              }),
              replace: true,
              resetScroll: false,
            })
          }
        />
      </div>
      <div className="chart-stats-scroll">
        <table className="song-diff-table">
          <TableHead
            names={[t.song.difficulty, t.charts.song, t.leaderboard.worth, t.leaderboard.players]}
          />
          <tbody>
            {fans.charts.map((chart) => (
              <tr key={chart.board}>
                <td>
                  <Difficulty level={chart.level} />
                </td>
                <td>
                  <FanLink chart={chart} />
                </td>
                <td className="num">{fanWorth(chart.worth)}</td>
                <td className="num">{format.number(chart.players)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!fans.count && <p className="meta">{fq ? t.charts.empty : t.leaderboard.noFan}</p>}
      <Pager page={fpage} pages={Math.ceil(fans.count / FANS_PAGE)} name="fpage" hash="charts" />
    </section>
  );
}

function Charts({ charts }: { charts: ChartCount[] }) {
  const { verified = false } = Route.useSearch();
  const t = useT();
  const format = useFormat();
  const [query, setQuery] = useState("");
  // the list follows a moment later, so typing never waits for its rows
  const folded = searchFold(useDeferredValue(query));
  const shown = charts.flatMap((chart) => {
    const song = catalogSong(chart.song);
    return song &&
      searchFold(song.title, song.artist, song.illustrator, song.chapter).includes(folded)
      ? [{ ...chart, song }]
      : [];
  });
  return (
    <section className="panel" id="charts">
      <div className="panel-head">
        <h2 className="panel-title">{t.tabs.charts}</h2>
        <Kind fan={false} />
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
  const { verified, fan, fq, fpage, hardest } = Route.useLoaderDeps();
  const loaded = Route.useLoaderData();
  const listed = useLiveData(
    fan
      ? { path: fanChartsPath(fpage, fq, hardest), topics: ["fan:*", topics.ranking] }
      : { path: chartCountsPath(verified), topics: ["chart:*", topics.ranking] },
    loaded,
    (raw: ChartCount[] | FanCharts, current) =>
      "fans" in current ? { fans: raw as FanCharts } : { charts: raw as ChartCount[] },
  );
  const t = useT();
  return (
    <Page>
      <div className="leaderboard-head">
        <div>
          <h1>{t.tabs.leaderboard}</h1>
          <PlaysFrom />
        </div>
        <a href="#charts" className="btn btn-ghost to-charts">
          {t.tabs.charts} <Arrow />
        </a>
      </div>
      <div className="leaderboard-layout">
        <Outlet />
        {"fans" in listed ? <Fans fans={listed.fans} /> : <Charts charts={listed.charts} />}
      </div>
    </Page>
  );
}

import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { ArrowDown, ButtonLink, cx, Empty, Input, TableCell, TableRow } from "judgeline";
import { type ComponentProps, type ReactNode, useDeferredValue, useState } from "react";
import * as v from "valibot";
import { catalogSong, searchFold } from "../catalog";
import { Page, PageHead } from "../components/chrome";
import {
  BoardTable,
  ChartLink,
  FanLink,
  Pager,
  PlaysFrom,
  RankingSearch,
  ScopeSwitch,
  SearchTabs,
} from "../components/plays";
import { Difficulty, Scroll, Section } from "../components/primitives";
import { FANS_PAGE, type FanCharts, fanChartsPath, fanWorth, getFanCharts } from "../fancharts";
import { useFormat, useT } from "../i18n";
import { useLiveData } from "../live";
import { type ChartCount, chartCountsPath, getChartCounts } from "../plays";
import { headT, pageHead, pageImage } from "../seo";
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
    const { fan, by } = match.search;
    const part = fan ? "fan" : by;
    const names = { fan: t.leaderboard.fanCharts, points: t.leaderboard.points };
    const title = [t.tabs.leaderboard, ...(part ? [names[part]] : [])].join(" · ");
    return pageHead({
      title,
      description: fan ? t.leaderboard.fanDescription : t.leaderboard.description,
      path: "/leaderboard",
      locale,
      image: pageImage(part ? `/leaderboard/${part}` : "/leaderboard", locale, title),
    });
  },
  component: LeaderboardPage,
});

/** The charts, which scroll beside the players where there's room for both. */
function Board({
  fan,
  switches,
  search,
  names,
  rows,
  className,
  children,
}: {
  fan: boolean;
  switches: ReactNode;
  search: ComponentProps<"input">;
  names: string[];
  rows: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const t = useT();
  return (
    <Section
      id="charts"
      title={t.tabs.charts}
      end={
        <>
          <SearchTabs
            label={t.tabs.charts}
            tabs={[t.leaderboard.official, t.leaderboard.fanCharts].map((name, option) => ({
              name,
              current: fan === (option === 1),
              search: { fan: option === 1 || undefined, fq: undefined, fpage: undefined },
            }))}
          />
          {switches}
          <Input {...search} type="search" className="sm:flex-1 sm:basis-56" />
        </>
      }
      className="flex max-h-[calc(100svh-1.5rem)] scroll-mt-3 flex-col md:max-h-[calc(100svh-var(--topbar)-2rem)] md:scroll-mt-[calc(var(--topbar)+1rem)] lg:sticky lg:top-[calc(var(--topbar)+1rem)]"
    >
      <Scroll aria-label={t.tabs.charts} className="min-h-0 overflow-x-hidden">
        <BoardTable
          names={names}
          className={cx(
            "[&_th:first-child]:w-24 max-xl:[&_:is(th,td)]:px-2 max-xl:[&_th:first-child]:w-19 max-xl:[&_th:last-child]:w-17",
            className,
          )}
        >
          {rows}
        </BoardTable>
      </Scroll>
      {children}
    </Section>
  );
}

function Fans({ fans }: { fans: FanCharts }) {
  const { fq, fpage, hardest } = Route.useLoaderDeps();
  const navigate = useNavigate({ from: Route.fullPath });
  const t = useT();
  const format = useFormat();
  return (
    <Board
      fan
      switches={
        // the fan charts most played first, or the hardest
        <SearchTabs
          label={t.leaderboard.worth}
          tabs={[t.leaderboard.mostPlayed, t.leaderboard.hardest].map((name, option) => ({
            name,
            current: hardest === (option === 1),
            search: { fsort: option === 1 ? "worth" : undefined, fpage: undefined },
          }))}
        />
      }
      search={{
        placeholder: t.leaderboard.searchFan,
        "aria-label": t.leaderboard.searchFan,
        // uncontrolled, the search only changes once its page loaded and would undo what's being typed
        defaultValue: fq,
        onChange: (event) =>
          void navigate({
            search: (search) => ({
              ...search,
              fq: event.target.value || undefined,
              fpage: undefined,
            }),
            replace: true,
            resetScroll: false,
          }),
      }}
      names={[t.song.difficulty, t.charts.song, t.leaderboard.worth, t.leaderboard.players]}
      className="[&_th:nth-child(3)]:w-20 max-xl:[&_th:nth-child(3)]:w-14 max-sm:[&_td_.slanted]:hidden"
      rows={fans.charts.map((chart) => (
        <TableRow key={chart.board}>
          <TableCell>
            <Difficulty level={chart.level} />
          </TableCell>
          <TableCell>
            <FanLink chart={chart} />
          </TableCell>
          <TableCell>{fanWorth(chart.worth)}</TableCell>
          <TableCell>{format.number(chart.players)}</TableCell>
        </TableRow>
      ))}
    >
      {!fans.count && <Empty>{fq ? t.charts.empty : t.leaderboard.noFan}</Empty>}
      <Pager page={fpage} pages={Math.ceil(fans.count / FANS_PAGE)} name="fpage" hash="charts" />
    </Board>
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
    <Board
      fan={false}
      switches={<ScopeSwitch board={verified ? 1 : 0} />}
      search={{
        placeholder: t.charts.searchPlaceholder,
        "aria-label": t.charts.searchLabel,
        value: query,
        onChange: (event) => setQuery(event.target.value),
      }}
      names={[t.song.difficulty, t.charts.song, t.leaderboard.players]}
      rows={shown.map((chart) => (
        <TableRow key={`${chart.song.id}:${chart.level}`}>
          <TableCell>
            <Difficulty level={chart.level} />
          </TableCell>
          <TableCell>
            <ChartLink song={chart.song.id} level={chart.level} verified={verified} />
          </TableCell>
          <TableCell>{format.number(chart.count)}</TableCell>
        </TableRow>
      ))}
    >
      {!shown.length && <Empty>{charts.length ? t.charts.empty : t.leaderboard.noCharts}</Empty>}
    </Board>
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
      <PageHead title={t.tabs.leaderboard} intro={<PlaysFrom />}>
        <ButtonLink href="#charts" look="glass" className="lg:hidden">
          {t.tabs.charts}
          <ArrowDown className="size-5" />
        </ButtonLink>
      </PageHead>
      <div className="grid gap-4.5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <Outlet />
        {"fans" in listed ? <Fans fans={listed.fans} /> : <Charts charts={listed.charts} />}
      </div>
    </Page>
  );
}

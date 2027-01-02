import { createFileRoute, notFound } from "@tanstack/react-router";
import { DocumentLink, Empty } from "judgeline";
import { customOfChart, customParams } from "../catalog";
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
import { Note, Section } from "../components/primitives";
import {
  FAN_SITES,
  type FanPlays,
  fanDifficulty,
  fanPlaysPath,
  fanSource,
  fanThumb,
  fanWorth,
} from "../fancharts";
import { useT } from "../i18n";
import { getFanPlays } from "../leaderboard";
import { useLiveData } from "../live";
import { CARDS, PLAYS_PAGE } from "../plays";
import { headT, pageHead, SITE } from "../seo";
import { topics } from "../topics";

// a fan chart's leaderboard: the verified plays of every file of it, without modifiers or with, each watched in the
// site's player. the page links to the chart on its site
export const Route = createFileRoute("/leaderboard_/fan/$id")({
  validateSearch: RankingSearch,
  loaderDeps: ({ search }) => ({ page: search.page ?? 1, modded: !!search.mods }),
  loader: async ({ params, deps }) => {
    const { chart, ...plays } = await getFanPlays({ data: { id: params.id, ...deps } });
    if (!chart) throw notFound();
    return { chart, ...plays };
  },
  head: ({ params, loaderData, match }) => {
    const { locale, t } = headT(match);
    const chart = loaderData?.chart;
    const title = chart ? `${chart.title} (${chart.level}) · ${t.song.plays}` : t.song.plays;
    return pageHead({
      title,
      description: chart
        ? [
            chart.composer,
            t.player.chartedBy(chart.charter),
            FAN_SITES[chart.site],
            rankedText(loaderData.plays) || t.song.noPlays,
          ].join(" · ")
        : title,
      path: `/leaderboard/fan/${params.id}`,
      locale,
      image: chart && { url: `${SITE}/og/fan/${chart.board}.png`, ...CARDS.replay, alt: title },
      noindex: true,
    });
  },
  component: FanPage,
});

function FanPage() {
  const { id } = Route.useParams();
  const { page, modded } = Route.useLoaderDeps();
  const loaded = Route.useLoaderData();
  const { chart, count, plays } = useLiveData(
    { path: fanPlaysPath(id, page, modded), topics: [topics.fan(loaded.chart.board)] },
    loaded,
    ({ chart, ...rest }: FanPlays, current) => ({ chart: chart ?? current.chart, ...rest }),
  );
  const t = useT();
  const site = FAN_SITES[chart.site];
  // a custom chapter's chart goes back to its song
  const song = chart.site === "phigrospp" ? customOfChart(chart.chart) : undefined;
  const source = fanSource(chart);
  return (
    <Page>
      <ChartHead
        back={
          song ? (
            <ToBack to="/charts/custom/$chapter/$song" params={customParams(song)}>
              {song.title}
            </ToBack>
          ) : (
            <ToBack to="/leaderboard" search={{ fan: true }}>
              {t.tabs.leaderboard}
            </ToBack>
          )
        }
        image={fanThumb(chart)}
        title={chart.title}
        note={
          <>
            {chart.composer} · {chart.level} {fanDifficulty(chart.difficulty)} ·{" "}
            {t.leaderboard.worth} {fanWorth(chart.worth)} · {t.player.chartedBy(chart.charter)}
            {!song && source && (
              <>
                {" · "}
                <DocumentLink href={source} rel="noreferrer" target="_blank">
                  {t.leaderboard.fanOn(site)}
                </DocumentLink>
              </>
            )}
          </>
        }
      />
      <Section title={t.song.plays} end={<ScopeSwitch board={modded ? 2 : 0} boards={[0, 2]} />}>
        <Note className="mb-3">
          <PlaysFrom />
        </Note>
        <PlaysTable plays={plays} />
        {!count && <Empty>{t.song.noPlays}</Empty>}
        <Pager page={page} pages={Math.ceil(count / PLAYS_PAGE)} />
      </Section>
    </Page>
  );
}

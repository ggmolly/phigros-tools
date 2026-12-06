import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { BackLink } from "../components/arrow";
import { Page } from "../components/chrome";
import { Pager, PlayCells, PlayHeadings, PlaysFrom, RankingSearch } from "../components/plays";
import { FAN_SITES, fanSource, fanThumb, getFanPlays } from "../fancharts";
import { useFormat, useT } from "../i18n";
import { useLiveReload } from "../live";
import { CARDS, PLAYS_PAGE } from "../plays";
import { headT, pageHead, SITE } from "../seo";
import { topics } from "../topics";

// a fan chart's leaderboard: the verified plays of every file of it, without modifiers, each watched in the site's
// player. the page links to the chart on its site
export const Route = createFileRoute("/leaderboard_/fan/$id")({
  validateSearch: RankingSearch,
  loaderDeps: ({ search }) => ({ page: search.page ?? 1 }),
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
      description: title,
      path: `/leaderboard/fan/${params.id}`,
      locale,
      image: chart && { url: `${SITE}/og/fan/${chart.board}.jpg`, ...CARDS.replay, alt: title },
      noindex: true,
    });
  },
  component: FanPage,
});

function FanPage() {
  const { page } = Route.useLoaderDeps();
  const { chart, count, plays } = Route.useLoaderData();
  const t = useT();
  const format = useFormat();
  const site = FAN_SITES[chart.site];
  useLiveReload([topics.fan(chart.board)]);
  return (
    <Page>
      <div className="chart-player-bar">
        <BackLink to="/leaderboard" search={{ fan: true }}>
          {t.tabs.leaderboard}
        </BackLink>
        <div className="chart-player-heading song-heading">
          <h1 className="panel-title">
            <span className="song-link">
              <img src={fanThumb(chart)} alt="" referrerPolicy="no-referrer" />
              {chart.title}
            </span>
          </h1>
          <p className="meta">
            {chart.composer} · {chart.level} {chart.difficulty.toFixed(1)} ·{" "}
            {t.player.chartedBy(chart.charter)} ·{" "}
            <a href={fanSource(chart)} className="text-link" rel="noreferrer" target="_blank">
              {t.leaderboard.fanOn(site)}
            </a>
          </p>
        </div>
      </div>
      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">{t.song.plays}</h2>
        </div>
        <PlaysFrom />
        <div className="chart-stats-scroll">
          <table className="song-diff-table plays-table">
            <PlayHeadings after={[t.song.played, ""]} />
            <tbody>
              {plays.map((play) => (
                <tr key={play.id}>
                  <PlayCells play={play} />
                  <td className="meta">{play.date ? format.date(play.date) : "-"}</td>
                  <td className="play-watch">
                    {play.replay && (
                      <Link to="/replays/$id" params={{ id: play.replay }} className="link-button">
                        {t.song.watch}
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!count && <p className="meta">{t.song.noPlays}</p>}
        <Pager page={page} pages={Math.ceil(count / PLAYS_PAGE)} />
      </section>
    </Page>
  );
}

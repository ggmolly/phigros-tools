import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { type CatalogSong, catalogChartTotals, catalogSongs, compareText } from "../catalog";
import { type ChartRow, getChartRows } from "../chartStats";
import { Arrow } from "../components/arrow";
import { mmss } from "../components/chart-overview";
import { SiteHeader } from "../components/chrome";
import { Difficulty, DifficultyFilter } from "../components/primitives";
import { useFormat, useT } from "../i18n";
import { LEVELS } from "../modules";
import {
  breadcrumbs,
  chartsImage,
  englishOnlyMeta,
  headT,
  jsonLd,
  localeUrl,
  pageLinks,
  pageMeta,
  SITE_NAME,
} from "../seo";

const PATH = "/charts/constants";

/** Every chart of the catalog, hardest first. */
const hardestFirst = () =>
  catalogSongs
    .flatMap((song) =>
      song.constants.flatMap((constant, level) =>
        constant == null ? [] : [{ song, level, constant }],
      ),
    )
    .sort((a, b) => b.constant - a.constant || compareText(a.song.title, b.song.title));

export const Route = createFileRoute("/charts/constants")({
  loader: () => getChartRows({ data: undefined }),
  head: ({ match }) => {
    const { locale, t } = headT(match);
    const hardest = hardestFirst()[0]!;
    const description = t.constants.description(
      String(catalogChartTotals.reduce((sum, total) => sum + total, 0)),
      `${hardest.song.title} ${LEVELS[hardest.level]} (${hardest.constant.toFixed(1)})`,
    );
    return {
      meta: [
        ...pageMeta({
          title: t.constants.title,
          description,
          path: PATH,
          locale,
          image: chartsImage(locale),
        }),
        ...englishOnlyMeta(locale),
      ],
      links: pageLinks(PATH, locale, true),
      scripts: [
        jsonLd({
          "@graph": [
            breadcrumbs(
              [
                [SITE_NAME, "/"],
                [t.tabs.charts, "/charts"],
                [t.constants.title, PATH],
              ],
              locale,
            ),
            {
              "@type": "Dataset",
              name: t.constants.title,
              description,
              url: localeUrl(PATH, locale),
              inLanguage: locale,
              creator: { "@type": "Organization", name: SITE_NAME, url: localeUrl("/", locale) },
              variableMeasured: [t.song.constant, t.song.stats.notes, t.song.stats.length],
            },
          ],
        }),
      ],
    };
  },
  component: ConstantsPage,
});

type Chart = { song: CatalogSong; level: number; constant: number; stats?: ChartRow };

function ConstantsPage() {
  const rows = Route.useLoaderData();
  const t = useT();
  const format = useFormat();
  const [difficulty, setDifficulty] = useState("");
  const stats = new Map(rows.map((row) => [`${row.song}:${row.level}`, row]));
  const charts: Chart[] = hardestFirst()
    .filter(({ level }) => difficulty === "" || level === Number(difficulty))
    .map((chart) => ({ ...chart, stats: stats.get(`${chart.song.id}:${chart.level}`) }));
  // one group per whole number of the constant, 16.0 to 16.9 together
  const groups = new Map<number, Chart[]>();
  for (const chart of charts) {
    const whole = Math.floor(chart.constant);
    groups.set(whole, [...(groups.get(whole) ?? []), chart]);
  }
  const count = t.constants.count(format.number(charts.length));
  const columns = [
    t.song.constant,
    t.constants.chart,
    t.song.stats.notes,
    t.song.stats.avgDensity,
    t.song.stats.peakDensity,
    t.song.stats.length,
  ];
  return (
    <>
      <SiteHeader />
      <main className="app-shell">
        <p className="meta breadcrumb">
          <Link to="/charts">{t.tabs.charts}</Link> / {t.constants.title}
        </p>
        <section className="panel min-w-0">
          <div className="panel-head">
            <h1 className="panel-title">{t.constants.title}</h1>
            <span className="panel-count">{count}</span>
            <nav className="page-links">
              <Link to="/rks" className="btn btn-ghost">
                {t.rks.title} <Arrow />
              </Link>
            </nav>
          </div>
          <p className="meta page-intro">{t.constants.intro}</p>
          <div className="filters">
            <DifficultyFilter value={difficulty} onChange={setDifficulty} />
          </div>
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users need to focus this region to scroll it. */}
          <section className="table-scroll" tabIndex={0} aria-label={t.charts.scrollable}>
            <table>
              <caption className="sr-only">{count}</caption>
              <thead>
                <tr>
                  {columns.map((name) => (
                    <th key={name} scope="col">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              {[...groups].map(([whole, group]) => (
                <tbody key={whole}>
                  <tr className="constant-group">
                    <th scope="rowgroup" colSpan={columns.length}>
                      {whole}.0 – {whole}.9
                    </th>
                  </tr>
                  {group.map(({ song, level, constant, stats }) => (
                    <tr key={`${song.id}:${level}`}>
                      <td className="num">{constant.toFixed(1)}</td>
                      <td>
                        <div className="record-song">
                          <Link
                            to="/charts/$id"
                            params={{ id: song.id }}
                            className="record-title record-pick arrow-link"
                          >
                            {song.title} <Difficulty level={LEVELS[level]!} />
                            <Arrow />
                          </Link>
                          <span className="record-artist">{song.artist}</span>
                        </div>
                      </td>
                      <td className="num">{stats?.notes ?? "-"}</td>
                      <td className="num">{stats ? `${stats.avgNps.toFixed(1)}/s` : "-"}</td>
                      <td className="num">{stats ? `${stats.peakNps}/s` : "-"}</td>
                      <td className="num">{stats ? mmss(stats.lengthSec) : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </section>
        </section>
      </main>
    </>
  );
}

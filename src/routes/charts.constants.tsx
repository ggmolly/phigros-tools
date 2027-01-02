import { createFileRoute } from "@tanstack/react-router";
import { LongTable, TableHeader } from "judgeline";
import { useDeferredValue, useState } from "react";
import { type CatalogSong, catalogSongs, catalogTotal, compareText } from "../catalog";
import { type ChartRow, getChartRows } from "../chartStats";
import { ChartsBreadcrumb, mmss } from "../components/chart-overview";
import { Page } from "../components/chrome";
import { ToMore } from "../components/links";
import {
  Difficulty,
  DifficultyFilter,
  EMPTY,
  Scroll,
  Section,
  TableHead,
} from "../components/primitives";
import { SongName, songTarget, TALL } from "../components/song-table";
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
      String(catalogTotal),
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
  // the list follows a moment later, so the pressed button never waits for its rows
  const shown = useDeferredValue(difficulty);
  const stats = new Map(rows.map((row) => [`${row.song}:${row.level}`, row]));
  const charts: Chart[] = hardestFirst()
    .filter(({ level }) => shown === "" || level === Number(shown))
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
    <Page>
      <ChartsBreadcrumb title={t.constants.title} />
      <Section
        level={1}
        title={t.constants.title}
        note={count}
        end={
          <div className="flex flex-wrap gap-2 px-1">
            <ToMore to="/rks">{t.rks.title}</ToMore>
            <ToMore to="/leaderboard" search={{ fan: true, fsort: "worth" }}>
              {t.leaderboard.fanCharts}
            </ToMore>
          </div>
        }
      >
        <p className="mb-4 max-w-3xl text-dim">{t.constants.intro}</p>
        <div className="mb-3 flex">
          <DifficultyFilter value={difficulty} onChange={setDifficulty} />
        </div>
        <Scroll aria-label={t.charts.scrollable} className={TALL}>
          <LongTable className="whitespace-nowrap min-w-190">
            <caption className="sr-only">{count}</caption>
            <TableHead names={columns} />
            {[...groups].map(([whole, group]) => (
              <tbody key={whole}>
                <tr>
                  <TableHeader
                    scope="rowgroup"
                    colSpan={columns.length}
                    className="pt-4 pb-1 text-base text-white"
                  >
                    {whole}.0 – {whole}.9
                  </TableHeader>
                </tr>
                {group.map(({ song, level, constant, stats }) => (
                  <tr key={`${song.id}:${level}`}>
                    <td className="text-lg">{constant.toFixed(1)}</td>
                    <td>
                      <SongName target={songTarget(song)} title={song.title} artist={song.artist}>
                        <Difficulty level={LEVELS[level]!} />
                      </SongName>
                    </td>
                    <td>{stats?.notes ?? EMPTY}</td>
                    <td>{stats ? `${stats.avgNps.toFixed(1)}/s` : EMPTY}</td>
                    <td>{stats ? `${stats.peakNps}/s` : EMPTY}</td>
                    <td>{stats ? mmss(stats.lengthSec) : EMPTY}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </LongTable>
        </Scroll>
      </Section>
    </Page>
  );
}

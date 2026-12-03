import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Arrow } from "../components/arrow";
import { SiteHeader } from "../components/chrome";
import { useT } from "../i18n";
import { calculateRanking, chartRks } from "../metrics";
import { useSave } from "../save-context";
import { breadcrumbs, headT, jsonLd, localeUrl, pageLinks, pageMeta, SITE_NAME } from "../seo";

const PATH = "/rks";
const ACCURACIES = [70, 80, 90, 95, 97, 98, 99, 99.5, 100];
const EXAMPLE = 15;

export const Route = createFileRoute("/rks")({
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return {
      meta: pageMeta({ title: t.rks.title, description: t.rks.description, path: PATH, locale }),
      links: pageLinks(PATH, locale),
      scripts: [
        jsonLd({
          "@graph": [
            breadcrumbs(
              [
                [SITE_NAME, "/"],
                [t.rks.title, PATH],
              ],
              locale,
            ),
            {
              "@type": "Article",
              headline: t.rks.title,
              description: t.rks.description,
              url: localeUrl(PATH, locale),
              inLanguage: locale,
              author: { "@type": "Organization", name: SITE_NAME, url: localeUrl("/", locale) },
            },
          ],
        }),
      ],
    };
  },
  component: RksPage,
});

/** How the ranking score is made, what each accuracy is worth, and what a player's own save needs to raise it. */
function RksPage() {
  const t = useT();
  const { loaded } = useSave();
  const [constant, setConstant] = useState(EXAMPLE);
  const [accuracy, setAccuracy] = useState(98);
  const ranking = loaded && calculateRanking(loaded.document);
  return (
    <>
      <SiteHeader />
      <main className="app-shell">
        <section className="panel rks-page">
          <h1 className="panel-title">{t.rks.title}</h1>
          <p>{t.rks.intro}</p>
          <p className="meta">{t.rks.legacy}</p>

          <h2>{t.rks.chartHeading}</h2>
          <p>{t.rks.chartText}</p>
          <div className="chart-stats-scroll">
            <table className="song-diff-table">
              <thead>
                <tr>
                  <th scope="col">{t.rks.accuracy}</th>
                  <th scope="col">{t.rks.share}</th>
                  <th scope="col">{t.rks.onChart(EXAMPLE.toFixed(1))}</th>
                </tr>
              </thead>
              <tbody>
                {ACCURACIES.map((value) => (
                  <tr key={value}>
                    <td className="num">{value}%</td>
                    <td className="num">{(chartRks(value, 1) * 100).toFixed(1)}%</td>
                    <td className="num">{chartRks(value, EXAMPLE).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2>{t.rks.calculator}</h2>
          <div className="rks-calc">
            <label>
              <span className="field-label">{t.song.constant}</span>
              <input
                className="field"
                type="number"
                min={1}
                max={17}
                step={0.1}
                value={constant}
                onChange={(event) => setConstant(event.target.valueAsNumber || 0)}
              />
            </label>
            <label>
              <span className="field-label">{t.rks.accuracy}</span>
              <input
                className="field"
                type="number"
                min={0}
                max={100}
                step={0.01}
                value={accuracy}
                onChange={(event) => setAccuracy(event.target.valueAsNumber || 0)}
              />
            </label>
          </div>
          <p aria-live="polite">{t.rks.result(chartRks(accuracy, constant).toFixed(2))}</p>

          <h2>{t.rks.raiseHeading}</h2>
          <p>{t.rks.raiseText}</p>
          {ranking && (
            <p>{t.rks.yours(ranking.rankingScore.toFixed(2), ranking.cutoff.toFixed(2))}</p>
          )}
          <Link to="/charts/constants" className="btn btn-ghost">
            {t.constants.title} <Arrow />
          </Link>
        </section>
      </main>
    </>
  );
}

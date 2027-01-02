import { createFileRoute } from "@tanstack/react-router";
import { Field, FieldLabel, HeaderTitle, Input, LongTable } from "judgeline";
import { type ReactNode, useState } from "react";
import { Page } from "../components/chrome";
import { ToMore } from "../components/links";
import { Note, Scroll, Section, TableHead } from "../components/primitives";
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

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-7 grid justify-items-start gap-3">
      <HeaderTitle className="text-xl">{title}</HeaderTitle>
      {children}
    </div>
  );
}

function NumberField({
  label,
  onChange,
  ...props
}: {
  label: string;
  value: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: string) => void;
}) {
  return (
    <Field className="sm:grid-cols-1 sm:*:not-first:col-start-1">
      <FieldLabel className="text-dim text-sm">{label}</FieldLabel>
      <Input
        {...props}
        type="number"
        className="w-32"
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

function RksPage() {
  const t = useT();
  const { records } = useSave();
  const [constant, setConstant] = useState(String(EXAMPLE));
  const [accuracy, setAccuracy] = useState("98");
  const ranking = records && calculateRanking(records);
  return (
    <Page>
      <Section level={1} title={t.rks.title}>
        <p className="max-w-3xl">{t.rks.intro}</p>
        <Note className="mt-3 max-w-3xl">{t.rks.legacy}</Note>
        <Part title={t.rks.chartHeading}>
          <p className="max-w-3xl">{t.rks.chartText}</p>
          <Scroll aria-label={t.rks.chartHeading} className="w-full max-w-3xl">
            <LongTable className="whitespace-nowrap max-sm:[&_:is(td,th)]:px-2.5">
              <TableHead names={[t.rks.accuracy, t.rks.share, t.rks.onChart(EXAMPLE.toFixed(1))]} />
              <tbody>
                {ACCURACIES.map((value) => (
                  <tr key={value}>
                    <td>{value}%</td>
                    <td>{(chartRks(value, 1) * 100).toFixed(1)}%</td>
                    <td>{chartRks(value, EXAMPLE).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </LongTable>
          </Scroll>
        </Part>
        <Part title={t.rks.calculator}>
          <div className="flex flex-wrap gap-x-5 gap-y-3">
            <NumberField
              label={t.song.constant}
              min={1}
              max={17}
              step={0.1}
              value={constant}
              onChange={setConstant}
            />
            <NumberField
              label={t.rks.accuracy}
              min={0}
              max={100}
              step={0.01}
              value={accuracy}
              onChange={setAccuracy}
            />
          </div>
          <p aria-live="polite">
            {t.rks.result(chartRks(Number(accuracy), Number(constant)).toFixed(2))}
          </p>
        </Part>
        <Part title={t.rks.raiseHeading}>
          <p className="max-w-3xl">{t.rks.raiseText}</p>
          {ranking && (
            <p className="max-w-3xl">
              {t.rks.yours(ranking.rankingScore.toFixed(2), ranking.cutoff.toFixed(2))}
            </p>
          )}
          <ToMore to="/charts/constants" className="mx-1">
            {t.constants.title}
          </ToMore>
        </Part>
      </Section>
    </Page>
  );
}

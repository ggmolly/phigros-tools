import { createFileRoute } from "@tanstack/react-router";
import { ChartTable } from "../components/chart-table";
import { useT } from "../i18n";
import { useSave } from "../save-context";
import { headT, pageMeta } from "../seo";

export const Route = createFileRoute("/_tool/records")({
  // empty when signed out, so kept out of search results
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return {
      meta: pageMeta({
        title: t.seo.recordsTitle,
        description: t.seo.recordsDescription,
        path: "/records",
        locale,
        noindex: true,
      }),
    };
  },
  component: RecordsRoute,
});

function RecordsRoute() {
  const { records } = useSave();
  const t = useT();
  if (!records) return null; // _tool.tsx redirects to "/" when signed out
  if (!records.songs.length) return <p className="panel meta">{t.profile.nothingPlayed}</p>;
  return <ChartTable records={records} />;
}

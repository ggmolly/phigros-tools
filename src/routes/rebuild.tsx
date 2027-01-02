import { createFileRoute } from "@tanstack/react-router";
import { Page } from "../components/chrome";
import { SignInDialog } from "../components/phigrospp";
import { Rebuild } from "../components/rebuild";
import { headT, pageMeta } from "../seo";

export const Route = createFileRoute("/rebuild")({
  // a tool for one player's save, reached from /phigrospp: kept out of search results
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return {
      meta: pageMeta({
        title: t.rebuild.title,
        description: t.rebuild.description,
        path: "/rebuild",
        locale,
        noindex: true,
      }),
    };
  },
  component: () => (
    <Page className="flex flex-col gap-4.5">
      <Rebuild />
      <SignInDialog />
    </Page>
  ),
});

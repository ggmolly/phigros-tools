import { createFileRoute } from "@tanstack/react-router";
import { Page } from "../components/chrome";
import { Link } from "../components/link";
import { SignInDialog } from "../components/phigrospp";
import { headT, pageMeta } from "../seo";

export const Route = createFileRoute("/link")({
  // reached from the Discord bot's /link only
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return {
      meta: pageMeta({
        title: t.link.title,
        description: t.link.description,
        path: "/link",
        locale,
        noindex: true,
      }),
    };
  },
  component: () => (
    <Page className="ppp-page">
      <Link />
      <SignInDialog />
    </Page>
  ),
});

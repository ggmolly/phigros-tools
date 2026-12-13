import { createFileRoute } from "@tanstack/react-router";
import { Page } from "../components/chrome";
import { LINK, Link } from "../components/link";
import { SignInDialog } from "../components/phigrospp";
import { englishOnlyMeta, headT, pageMeta } from "../seo";

export const Route = createFileRoute("/link")({
  // reached from the Discord bot's /link only
  head: ({ match }) => {
    const { locale } = headT(match);
    return {
      meta: [
        ...pageMeta({
          title: LINK.title,
          description: LINK.description,
          path: "/link",
          locale,
          noindex: true,
        }),
        ...englishOnlyMeta(locale),
      ],
    };
  },
  component: () => (
    <Page className="ppp-page">
      <Link />
      <SignInDialog />
    </Page>
  ),
});

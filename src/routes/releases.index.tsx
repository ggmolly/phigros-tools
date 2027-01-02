import { createFileRoute } from "@tanstack/react-router";
import { Card, CardBody, CardMedia, Cards, HeaderTitle } from "judgeline";
import { Page, PageHead } from "../components/chrome";
import { ToCard, ToMore } from "../components/links";
import { ModMedia } from "../components/mods";
import { ReleaseFacts } from "../components/releases";
import { useT } from "../i18n";
import { releaseTag } from "../release";
import { getReleases } from "../releases";
import { headT, pageHead } from "../seo";

export const Route = createFileRoute("/releases/")({
  loader: () => getReleases(),
  head: ({ loaderData, match }) => {
    const { locale, t } = headT(match);
    return pageHead({
      title: t.releasesPage.title,
      description: [
        t.releasesPage.description,
        ...(loaderData?.notes.slice(0, 3) ?? []).map(
          (note) => `${releaseTag(note)}: ${note.title}`,
        ),
      ].join(" · "),
      path: "/releases",
      locale,
    });
  },
  component: ReleasesPage,
});

function ReleasesPage() {
  const { notes } = Route.useLoaderData();
  const t = useT();
  return (
    <Page>
      <PageHead title={t.releasesPage.title} intro={t.releasesPage.description}>
        <ToMore to="/phigrospp">{t.ppp.get}</ToMore>
      </PageHead>
      {/* the newest note leads across the width */}
      <Cards className="*:first:col-span-full">
        {notes.map((note, index) => (
          <li key={note.slug}>
            <Card className="animate-rise">
              {note.shown && (
                <CardMedia>
                  <ModMedia {...note.shown} folder="/releases/" slanted eager={index === 0} />
                </CardMedia>
              )}
              <CardBody>
                <HeaderTitle className={index === 0 ? "text-3xl lg:text-5xl" : "text-3xl"}>
                  <ToCard to="/releases/$slug" params={{ slug: note.slug }}>
                    {note.title}
                  </ToCard>
                </HeaderTitle>
                <ReleaseFacts release={note} />
                <p className={index === 0 ? "max-w-208 text-lg" : "line-clamp-3"}>{note.summary}</p>
              </CardBody>
            </Card>
          </li>
        ))}
      </Cards>
    </Page>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { Arrow } from "../components/arrow";
import { Page } from "../components/chrome";
import { ModMedia } from "../components/mods";
import { ReleaseFacts } from "../components/releases";
import { useT } from "../i18n";
import { getReleases } from "../releases";
import { headT, pageHead } from "../seo";

export const Route = createFileRoute("/releases/")({
  loader: () => getReleases(),
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return pageHead({
      title: t.releasesPage.title,
      description: t.releasesPage.description,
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
    <Page className="mods-page">
      <div className="leaderboard-head">
        <div>
          <h1>{t.releasesPage.title}</h1>
          <p className="ppp-cta">{t.releasesPage.description}</p>
        </div>
        <Link to="/phigrospp" className="btn btn-ghost">
          {t.ppp.get} <Arrow />
        </Link>
      </div>
      <ul className="mods releases">
        {notes.map((note, index) => (
          <li key={note.slug}>
            <article className="panel mod release">
              {note.shown && (
                <ModMedia {...note.shown} folder="/releases/" slanted eager={index === 0} />
              )}
              <h2 className="mod-name">
                <Link className="card-link" to="/releases/$slug" params={{ slug: note.slug }}>
                  {note.title}
                </Link>
              </h2>
              <ReleaseFacts release={note} />
              <p className="mod-text">{note.summary}</p>
            </article>
          </li>
        ))}
      </ul>
    </Page>
  );
}

import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Arrow, BackLink } from "../components/arrow";
import { Page } from "../components/chrome";
import { Readme } from "../components/mods";
import { ReleaseContents, ReleaseFacts } from "../components/releases";
import { useT } from "../i18n";
import { getRelease, releaseImage } from "../releases";
import { headT, jsonLd, localeUrl, pageHead } from "../seo";

// link previews show the note's title and what it shows first (server/cards/)
export const Route = createFileRoute("/releases/$slug")({
  loader: async ({ params }) => {
    const found = await getRelease({ data: params.slug });
    if (!found) throw notFound();
    return found;
  },
  head: ({ loaderData, match }) => {
    if (!loaderData) return {};
    const { locale } = headT(match);
    const { note } = loaderData;
    const path = `/releases/${note.slug}`;
    const image = releaseImage(note);
    return {
      ...pageHead({ title: note.title, description: note.summary, path, locale, image }),
      scripts: [
        jsonLd({
          "@type": "BlogPosting",
          headline: note.title,
          description: note.summary,
          datePublished: note.date,
          image: image.url,
          url: localeUrl(path, locale),
        }),
      ],
    };
  },
  component: ReleasePage,
});

function ReleasePage() {
  const { note, newer, older } = Route.useLoaderData();
  const t = useT();
  const sections = note.blocks.flatMap((block) =>
    block.kind === "heading" && block.level === 2 ? [block.spans] : [],
  );
  return (
    <Page className="mods-page mod-page">
      <div className="chart-player-bar">
        <BackLink to="/releases">{t.releasesPage.title}</BackLink>
      </div>
      <div className="mod-side">
        <section className="panel mod mod-hero release">
          <h1 className="mod-name">{note.title}</h1>
          <ReleaseFacts release={note} />
          {sections.length > 1 && (
            <ReleaseContents sections={sections} label={t.releasesPage.contents} />
          )}
          {note.phigrospp && (
            <footer>
              <Link className="btn" to="/phigrospp">
                {t.ppp.get} <Arrow />
              </Link>
            </footer>
          )}
        </section>
        {(newer || older) && (
          <nav className="release-around" aria-label={t.releasesPage.title}>
            {[newer, older].map(
              (around) =>
                around && (
                  <Link
                    key={around.slug}
                    className={around === newer ? "newer" : undefined}
                    to="/releases/$slug"
                    params={{ slug: around.slug }}
                  >
                    {around.title} <Arrow />
                  </Link>
                ),
            )}
          </nav>
        )}
      </div>
      <section className="panel release-note">
        <Readme blocks={note.blocks} folder="/releases/" />
      </section>
    </Page>
  );
}

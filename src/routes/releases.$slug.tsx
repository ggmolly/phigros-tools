import { createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowRight } from "judgeline";
import { Page } from "../components/chrome";
import { ToBack, ToButton, ToMore } from "../components/links";
import { Reading, Readme } from "../components/mods";
import { Section } from "../components/primitives";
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
    <Page>
      <ToBack to="/releases" className="mx-1 mb-4">
        {t.releasesPage.title}
      </ToBack>
      <Reading
        side={
          <>
            <Section className="grid gap-3.5">
              <h1 className="text-4xl">{note.title}</h1>
              <ReleaseFacts release={note} />
              {sections.length > 1 && (
                <ReleaseContents sections={sections} label={t.releasesPage.contents} />
              )}
              {note.phigrospp && (
                <ToButton to="/phigrospp" className="mx-1 justify-self-start">
                  {t.ppp.get}
                  <ArrowRight className="size-5" />
                </ToButton>
              )}
            </Section>
            {(newer || older) && (
              <nav className="mt-4 grid gap-2 px-2" aria-label={t.releasesPage.title}>
                {newer && (
                  <ToBack
                    to="/releases/$slug"
                    params={{ slug: newer.slug }}
                    className="justify-start text-start"
                  >
                    {newer.title}
                  </ToBack>
                )}
                {older && (
                  <ToMore
                    to="/releases/$slug"
                    params={{ slug: older.slug }}
                    className="justify-end text-end"
                  >
                    {older.title}
                  </ToMore>
                )}
              </nav>
            )}
          </>
        }
      >
        <Section>
          <Readme blocks={note.blocks} folder="/releases/" />
        </Section>
      </Reading>
    </Page>
  );
}

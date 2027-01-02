import { createFileRoute, notFound, redirect, useLoaderData } from "@tanstack/react-router";
import { Page } from "../components/chrome";
import { DocsNav } from "../components/docs";
import { ToBack, ToMore } from "../components/links";
import { Reading, Readme } from "../components/mods";
import { Section } from "../components/primitives";
import { docsHead, getDoc } from "../docs";

export const Route = createFileRoute("/docs/$")({
  loader: async ({ params }) => {
    // the page's address before its name was spelled as the rest of the site
    if (params._splat === "favourites")
      throw redirect({ to: "/docs/$", params: { _splat: "favorites" }, statusCode: 301 });
    const page = await getDoc({ data: params._splat ?? "" });
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData, params }) =>
    loaderData ? docsHead(loaderData.title, loaderData.summary, params._splat ?? "") : {},
  component: DocsPage,
});

function DocsPage() {
  const page = Route.useLoaderData();
  const path = Route.useParams()._splat ?? "";
  const docs = useLoaderData({ from: "/docs" });
  // its sections are its biggest headings: a guide's, or the names of a part of the API
  const top = Math.min(
    ...page.blocks.flatMap((block) => (block.kind === "heading" ? [block.level] : [])),
  );
  const sections = page.blocks.flatMap((block) =>
    block.kind === "heading" && block.level === top ? [block.spans] : [],
  );
  const all = docs.groups.flatMap((group) => group.pages);
  const at = all.findIndex((link) => link.slug === path);
  const before = all[at - 1];
  const after = all[at + 1];
  return (
    <Page>
      {/* a phone reads the page before the way to the others */}
      <Reading side={<DocsNav path={path} sections={sections} />} className="max-lg:order-1">
        <Section>
          <article>
            <h1 className="wrap-break-word mb-4 text-4xl">{page.title}</h1>
            <Readme blocks={page.blocks} />
          </article>
          <nav className="mt-8 flex flex-wrap justify-between gap-3 border-line border-t px-1 pt-4">
            {before && (
              <ToBack to="/docs/$" params={{ _splat: before.slug }}>
                {before.title}
              </ToBack>
            )}
            {after && (
              <ToMore to="/docs/$" params={{ _splat: after.slug }} className="ms-auto">
                {after.title}
              </ToMore>
            )}
          </nav>
        </Section>
      </Reading>
    </Page>
  );
}

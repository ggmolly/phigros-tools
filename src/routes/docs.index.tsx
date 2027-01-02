import { createFileRoute, useLoaderData } from "@tanstack/react-router";
import { ArrowRight, Card, CardBody, Cards, HeaderTitle } from "judgeline";
import { Page, PageHead } from "../components/chrome";
import { DocsSearch } from "../components/docs";
import { ToButton, ToCard } from "../components/links";
import { docsHead } from "../docs";
import { DOCS_ABOUT } from "../seo";

export const Route = createFileRoute("/docs/")({
  head: () => docsHead("Phigros++ docs", DOCS_ABOUT, ""),
  component: DocsHome,
});

function DocsHome() {
  const docs = useLoaderData({ from: "/docs" });
  return (
    <Page>
      <PageHead title="Phigros++ docs" intro={DOCS_ABOUT}>
        <ToButton to="/docs/$" params={{ _splat: "your-first-mod" }}>
          Your first mod
          <ArrowRight className="size-5" />
        </ToButton>
      </PageHead>
      <DocsSearch className="max-w-xl" />
      {docs.groups.map((group) => (
        <section key={group.title}>
          <HeaderTitle className="mt-8 mb-3">{group.title}</HeaderTitle>
          <Cards>
            {group.pages.map((page) => (
              <li key={page.slug}>
                <Card className="animate-rise">
                  <CardBody>
                    <HeaderTitle level={3}>
                      <ToCard to="/docs/$" params={{ _splat: page.slug }}>
                        {page.title}
                      </ToCard>
                    </HeaderTitle>
                    <p className="text-dim">{page.summary}</p>
                  </CardBody>
                </Card>
              </li>
            ))}
          </Cards>
        </section>
      ))}
    </Page>
  );
}

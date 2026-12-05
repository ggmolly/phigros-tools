import { createFileRoute } from "@tanstack/react-router";
import { Page } from "../components/chrome";
import { Projects } from "../components/editor/projects";
import { headT, pageLinks, pageMeta } from "../seo";
import styles from "../styles/editor.css?url";

export const Route = createFileRoute("/editor/")({
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return {
      meta: pageMeta({
        title: t.seo.editorTitle,
        description: t.seo.editorDescription,
        path: "/editor",
        locale,
      }),
      links: [...pageLinks("/editor", locale), { rel: "stylesheet", href: styles }],
    };
  },
  component: ProjectsPage,
});

// projects live in IndexedDB, so the server sends an empty page
function ProjectsPage() {
  return (
    <Page className="editor-home">
      <Projects />
    </Page>
  );
}

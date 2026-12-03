import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "../components/chrome";
import { Editor } from "../components/editor";
import { headT, pageMeta } from "../seo";
import styles from "../styles/editor.css?url";

export const Route = createFileRoute("/editor/$id")({
  head: ({ match, params }) => {
    const { locale, t } = headT(match);
    return {
      meta: [
        ...pageMeta({
          title: t.seo.editorTitle,
          description: t.seo.editorDescription,
          path: `/editor/${params.id}`,
          locale,
        }),
        { name: "robots", content: "noindex" },
      ],
      links: [{ rel: "stylesheet", href: styles }],
    };
  },
  component: EditorPage,
});

/** One project of this browser: it lives in IndexedDB, so the server sends an empty page. */
function EditorPage() {
  const { id } = Route.useParams();
  return (
    <>
      <SiteHeader />
      <main className="app-shell editor-page">
        <Editor id={id} />
      </main>
    </>
  );
}

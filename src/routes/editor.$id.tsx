import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "../components/chrome";
import { Editor } from "../components/editor";
import { headT, pageImage, pageMeta } from "../seo";

export const Route = createFileRoute("/editor/$id")({
  staticData: { footer: "min-[56em]:hidden" },
  head: ({ match, params }) => {
    const { locale, t } = headT(match);
    return {
      meta: [
        ...pageMeta({
          title: t.seo.editorTitle,
          description: t.seo.editorDescription,
          path: `/editor/${params.id}`,
          locale,
          image: pageImage("/editor", locale, t.seo.editorTitle),
        }),
        { name: "robots", content: "noindex" },
      ],
    };
  },
  component: EditorPage,
});

// projects live in IndexedDB, so the server sends an empty page
function EditorPage() {
  const { id } = Route.useParams();
  return (
    <>
      <SiteHeader />
      <main
        id="main"
        className="mx-auto flex w-[calc(100%-1.5rem)] flex-col py-3 min-[56em]:h-[calc(100dvh-var(--topbar))] min-[56em]:w-[calc(100%-2rem)]"
      >
        <Editor id={id} />
      </main>
    </>
  );
}

import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { SiteHeader, type TabId, toolTabs } from "../components/chrome";
import { SignInDialog } from "../components/phigrospp";
import { useT } from "../i18n";
import type { Messages } from "../i18n/messages";
import { useSave } from "../save-context";
import { headT, pageLinks } from "../seo";

export const Route = createFileRoute("/_tool")({
  head: ({ match }) => ({ links: pageLinks("/", headT(match).locale) }),
  component: ToolLayout,
});

// a save's warning in the reader's language, one kept by an older build as it was written
function said(warning: string, t: Messages) {
  const [kind, module = "", version = "", known = ""] = warning.split(" ");
  if (kind === "failed") return t.tool.moduleFailed(module);
  if (kind === "newer") return t.tool.moduleNewer(module, version, known);
  return warning;
}

/** The four tabs share one layout (topbar, dialogs); each tab's own content is a real child route (see _tool.*.tsx).
 * The signed-in profile's save lives in <SaveProvider> at the root, so it survives visiting /charts. */
function ToolLayout() {
  const { loaded, log, storageReady } = useSave();
  const t = useT();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname as TabId });
  const tabIds = toolTabs(!!loaded);
  const activeTab = tabIds.includes(pathname) ? pathname : "/";
  // A tab that can't show anything yet (e.g. /records once signed out) goes back to "/".
  // biome-ignore lint/correctness/useExhaustiveDependencies: navigate isn't wrapped in useCallback (the project relies on the React Compiler instead), so listing it would re-run this every render.
  useEffect(() => {
    // Only for the tool's own tabs: while following a link out (e.g. to /charts/$id) this layout briefly sees the new path.
    const anyTab = toolTabs(true);
    if (storageReady && anyTab.includes(pathname) && pathname !== activeTab)
      void navigate({ to: activeTab, replace: true });
  }, [storageReady, pathname, activeTab]);
  return (
    <>
      <a className="skip-link" href="#results">
        {t.tool.skip}
      </a>
      <SiteHeader />
      <main id="overview" className="app-shell">
        <SignInDialog />
        <div id="results">
          {loaded?.document.warnings?.length ? (
            <div className="panel" role="status">
              <p className="warning">
                {loaded.document.warnings.map((warning) => said(warning, t)).join(" ")}
              </p>
            </div>
          ) : undefined}
          <Outlet />
        </div>

        <div id="log" role="status" aria-live="polite" hidden={!log.startsWith("✗")}>
          {log}
        </div>
      </main>
    </>
  );
}

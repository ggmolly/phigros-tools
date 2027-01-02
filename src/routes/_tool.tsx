import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { PAGE, SiteHeader, type TabId, toolTabs } from "../components/chrome";
import { SignInDialog } from "../components/phigrospp";
import { Section } from "../components/primitives";
import { Rich, useT } from "../i18n";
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

function ToolLayout() {
  const { account, home, storageReady } = useSave();
  const t = useT();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname as TabId });
  const tabIds = toolTabs(!!account);
  const activeTab = tabIds.includes(pathname) ? pathname : "/";
  const warnings = home?.document?.warnings;
  // a tab that can't show anything yet (/records once signed out) goes back to "/"
  // biome-ignore lint/correctness/useExhaustiveDependencies: navigate isn't wrapped in useCallback (the project relies on the React Compiler instead), so listing it would re-run this every render.
  useEffect(() => {
    // only for the tool's own tabs: while following a link out, this layout briefly sees the new path
    const anyTab = toolTabs(true);
    if (storageReady && anyTab.includes(pathname) && pathname !== activeTab)
      void navigate({ to: activeTab, replace: true });
  }, [storageReady, pathname, activeTab]);
  return (
    <>
      <SiteHeader />
      <main id="main" className={PAGE}>
        <SignInDialog />
        {warnings?.length ? (
          <Section role="status" className="mb-4 text-perfect">
            {warnings.map((warning) => said(warning, t)).join(" ")}
          </Section>
        ) : undefined}
        {home && !home.document && ["/", "/records"].includes(pathname) && (
          <Section className="mb-4 text-dim">
            <Rich text={t.tool.noSave} />
          </Section>
        )}
        <Outlet />
      </main>
    </>
  );
}

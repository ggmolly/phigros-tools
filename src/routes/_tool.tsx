import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { SiteHeader, type TabId, toolTabs } from "../components/chrome";
import { ImportOptions } from "../components/import";
import { SignInDialog } from "../components/phigrospp";
import { DialogHead } from "../components/primitives";
import { useT } from "../i18n";
import type { Messages } from "../i18n/messages";
import { useSave } from "../save-context";
import { headT, pageLinks } from "../seo";

export const Route = createFileRoute("/_tool")({
  head: ({ match }) => ({ links: pageLinks("/", headT(match).locale) }),
  component: ToolLayout,
});

function download(name: string, value: string | Uint8Array, type = "application/octet-stream") {
  const url = URL.createObjectURL(
    new Blob([typeof value === "string" ? value : new Uint8Array(value)], { type }),
  );
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url));
}

// a save's warning in the reader's language, one kept by an older build as it was written
function said(warning: string, t: Messages) {
  const [kind, module = "", version = "", known = ""] = warning.split(" ");
  if (kind === "failed") return t.tool.moduleFailed(module);
  if (kind === "newer") return t.tool.moduleNewer(module, version, known);
  return warning;
}

/** The four tabs share one layout (topbar, import band, dialogs); each tab's own content is a real child
 * route (see _tool.*.tsx). The loaded save lives in <SaveProvider> at the root, so it survives visiting /charts. */
function ToolLayout() {
  const { loaded, account, log, unsupportedZip, storageReady, fileInput, openFile } = useSave();
  const t = useT();
  const navigate = useNavigate();
  const importDialog = useRef<HTMLDialogElement>(null);
  const openImport = () => importDialog.current?.showModal();
  const pathname = useRouterState({ select: (state) => state.location.pathname as TabId });
  // the open save is the signed-in Phigros++ profile's, known from the page's cookie before storage is read
  const profileSave = !!account && account === loaded?.playerId;
  const tabIds = toolTabs(!!loaded, profileSave);
  const activeTab = tabIds.includes(pathname) ? pathname : "/";
  // A tab that can't show anything yet (e.g. /records after a reload, before a save is opened) goes back to "/".
  // biome-ignore lint/correctness/useExhaustiveDependencies: navigate isn't wrapped in useCallback (the project relies on the React Compiler instead), so listing it would re-run this every render.
  useEffect(() => {
    // Only for the tool's own tabs: while following a link out (e.g. to /charts/$id) this layout briefly sees the new path.
    const anyTab = toolTabs(true, true);
    if (storageReady && anyTab.includes(pathname) && pathname !== activeTab)
      void navigate({ to: activeTab, replace: true });
  }, [storageReady, pathname, activeTab]);
  return (
    <>
      <a className="skip-link" href="#results">
        {t.tool.skip}
      </a>
      <SiteHeader>
        {/* a Phigros++ profile has no Import: its save comes from the game */}
        {loaded && !profileSave && (
          <button type="button" className="btn btn-ghost import-open" onClick={openImport}>
            {t.menu.import}
          </button>
        )}
      </SiteHeader>
      <main id="overview" className="app-shell">
        {/* With no save open, the main menu's Import entry offers these instead; with one open, the header's
         * Import button does (in a dialog, so the import methods don't push every tab's content down). */}
        {!loaded && unsupportedZip && (
          <section id="import" className="import-band" aria-labelledby="import-heading">
            <div className="import-heading">
              <h2 id="import-heading">{t.menu.importSave}</h2>
              <p>{t.tool.importTagline}</p>
            </div>
            <ImportOptions />
          </section>
        )}
        <dialog
          ref={importDialog}
          id="importDialog"
          closedby="any"
          aria-labelledby="import-dialog-heading"
        >
          <DialogHead
            id="import-dialog-heading"
            title={t.menu.importSave}
            close={t.tool.closeImport}
          />
          <p className="meta">{t.tool.importDialogText}</p>
          {/* Each option opens its own dialog or picker: close this one first (capture runs before their click). */}
          <div className="import-list" onClickCapture={() => importDialog.current?.close()}>
            <ImportOptions />
          </div>
        </dialog>
        <input
          ref={fileInput}
          id="file"
          className="file-input"
          tabIndex={-1}
          aria-hidden="true"
          type="file"
          accept=".zip,.json,application/zip,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void openFile(file);
          }}
        />
        <SignInDialog />

        <div id="results">
          {loaded?.document.warnings?.length ? (
            <div className="panel" role="status">
              <p className="warning">
                {loaded.document.warnings.map((warning) => said(warning, t)).join(" ")}
              </p>
            </div>
          ) : undefined}
          {unsupportedZip ? (
            <div className="panel">
              <p className="warning">{t.tool.unsupportedZip}</p>
              <button
                type="button"
                className="btn"
                onClick={() => download(unsupportedZip.name, unsupportedZip.bytes)}
              >
                {t.tool.downloadZip}
              </button>
            </div>
          ) : (
            <Outlet />
          )}
        </div>

        <div id="log" role="status" aria-live="polite" hidden={!log.startsWith("✗")}>
          {log}
        </div>
      </main>
    </>
  );
}

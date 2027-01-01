import { createLink, Link, useLoaderData, useRouterState } from "@tanstack/react-router";
import {
  Fragment,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { setLocale, useFormat, useLocale, useT } from "../i18n";
import { isLocale, LOCALE_NAME, LOCALES } from "../i18n/locales";
import { pressed } from "../keys";
import { calculateRanking } from "../metrics";
import { report } from "../report";
import { useSave } from "../save-context";
import { DISCORD, DOCS } from "../seo";
import { DISCORD_MARK } from "../site";
import { Avatar } from "./primitives";

const Jump = lazy(() => import("./jump"));

// x%, y% and size of each bokeh dot
const BOKEH: [number, number, number][] = [
  [12, 18, 70],
  [86, 12, 46],
  [94, 48, 80],
  [30, 92, 58],
  [62, 70, 36],
  [6, 84, 90],
  [48, 6, 30],
];

export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      {BOKEH.map(([x, y, size], index) => (
        <span
          key={`${x}-${y}`}
          className="bokeh"
          style={{
            left: `${x}%`,
            top: `${y}%`,
            width: size,
            height: size,
            animationDelay: `${index * -4}s`,
          }}
        />
      ))}
    </div>
  );
}

// the star count is fetched by the root loader on the server (src/stars.ts)
function HeaderLinks() {
  const { stars } = useLoaderData({ from: "__root__" });
  const t = useT();
  const format = useFormat();
  return (
    <div className="header-links">
      <a className="header-link" href={DISCORD} target="_blank" rel="noopener noreferrer">
        <svg className="header-icon" viewBox="0 0 24 24" fill="currentColor">
          <title>Discord</title>
          <path d={DISCORD_MARK} />
        </svg>
      </a>
      <a
        className="header-link"
        href="https://github.com/ggmolly/phigros-tools"
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t.header.github}
      >
        <svg className="header-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
        </svg>
        {stars != null && <span>★ {format.number(stars)}</span>}
      </a>
    </div>
  );
}

// the header says which tab is the current one: the router keeps the page left as current until the next one is loaded,
// and marks "/" and "/charts" on the pages under them
const Tab = createLink(
  ({ current, ...props }: { current: boolean } & React.ComponentProps<"a">) => (
    <a {...props} className="tab" aria-current={current ? "page" : undefined} />
  ),
);

export type TabId =
  | "/"
  | "/records"
  | "/friends"
  | "/devices"
  | "/charts"
  | "/leaderboard"
  | "/rooms"
  | "/mods"
  | "/editor"
  | "/phigrospp";
const TAB_KEY = {
  "/records": "records",
  "/friends": "friends",
  "/devices": "devices",
  "/charts": "charts",
  "/leaderboard": "leaderboard",
  "/rooms": "rooms",
  "/mods": "mods",
  "/editor": "editor",
} as const satisfies Record<Exclude<TabId, "/" | "/phigrospp">, string>;

// the choice is kept in a cookie and in the URL prefix
function LanguageSwitch() {
  const t = useT();
  const locale = useLocale();
  return (
    <select
      className="lang-switch"
      aria-label={t.header.language}
      value={locale}
      onChange={(event) => isLocale(event.target.value) && setLocale(event.target.value)}
    >
      {LOCALES.map((code) => (
        <option key={code} value={code}>
          {LOCALE_NAME[code]}
        </option>
      ))}
    </select>
  );
}

export function toolTabs(signedIn: boolean): TabId[] {
  return signedIn ? ["/", "/records", "/friends", "/devices"] : ["/"];
}

function PlayerTag() {
  const { home, records } = useSave();
  if (!home || !records) return null;
  const { document, profile } = home;
  return (
    <Link to="/" className="player-tag">
      <Avatar
        className="player-avatar"
        name={document?.profile?.avatar || document?.summary?.avatar || profile.player.avatar}
      />
      <span className="player-name">{profile.player.name}</span>
      <span className="player-rks">
        <span className="sr-only">RKS </span>
        {calculateRanking(records).rankingScore.toFixed(2)}
      </span>
    </Link>
  );
}

export function SiteHeader() {
  const { account, home } = useSave();
  const t = useT();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const tabs = useRef<HTMLDivElement>(null);
  const [jumping, setJumping] = useState(false);
  const pages = [
    ...toolTabs(!!account),
    "/charts" as const,
    "/leaderboard" as const,
    "/rooms" as const,
    "/mods" as const,
    "/editor" as const,
    "/phigrospp" as const,
  ];
  // whoever isn't signed in has the last one as a button, always in sight
  const tabIds = account ? pages : pages.slice(0, -1);
  const tabName = (id: TabId) =>
    // "/" is the profile when signed in and the home page otherwise, which is about Phigros++
    id === "/phigrospp"
      ? t.ppp.get
      : id !== "/"
        ? t.tabs[TAB_KEY[id]]
        : account
          ? t.tabs.profile
          : t.tabs.home;
  // a chart's ranking, a player's page and a replay are reached from the leaderboard
  const activeTab: TabId | undefined =
    pathname.startsWith("/leaderboard") ||
    pathname.startsWith("/players/") ||
    pathname.startsWith("/replays/") ||
    /^\/charts\/[^/]+\/plays\//.test(pathname)
      ? "/leaderboard"
      : pathname.startsWith("/charts")
        ? "/charts"
        : pathname.startsWith("/mods")
          ? "/mods"
          : /^\/(rooms|tournaments)\b/.test(pathname)
            ? "/rooms"
            : pathname.startsWith("/editor")
              ? "/editor"
              : ["/phigrospp", "/rebuild", "/cloud-save"].includes(pathname)
                ? "/phigrospp"
                : (pages.find((id) => id === pathname) ??
                  // no tab leads to the admin's page, to the release notes, to the roadmap, to the docs or to the bans
                  (/^\/(admin|releases|roadmap|docs|punishments)\b/.test(pathname)
                    ? undefined
                    : "/"));
  const shown = tabIds.find((id) => id === activeTab);
  // the strip scrolls when it's too long for the window: bring the current tab to its middle
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new page moves the strip or closes the menu, not every render.
  useLayoutEffect(() => {
    const nav = tabs.current!;
    // browsers from before mid 2023 throw when it's already closed
    if (nav.hidePopover && nav.matches(":popover-open")) nav.hidePopover();
    const tab = nav.querySelector<HTMLElement>("[aria-current]");
    if (tab) nav.scrollLeft = tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2;
  }, [pathname]);
  // the editor has a palette of its own on the same keys (editor/commands.ts)
  const editing = pathname.startsWith("/editor/");
  useEffect(() => {
    if (editing) return;
    const press = (event: KeyboardEvent) => {
      if (pressed(event) !== "Ctrl+KeyK") return;
      event.preventDefault();
      setJumping(true);
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [editing]);
  return (
    <>
      <a className="skip-link" href="#main">
        {t.tool.skip}
      </a>
      <header className="topbar">
        <nav className="site-nav" aria-label={t.tabs.label}>
          {/* a narrow screen opens the tabs from this button, a wide one shows them in a row */}
          <button type="button" className="tab menu-button" popoverTarget="tabs">
            {shown && <span className="sr-only">{t.tabs.label}</span>}
            <span>{shown ? tabName(shown) : t.tabs.label}</span>
          </button>
          <div
            ref={tabs}
            id="tabs"
            popover="auto"
            className="tabs"
            // or the router gives the strip of the next page the scroll of this one
            data-scroll-restoration-id={`tabs ${activeTab}`}
          >
            {tabIds.map((id) => (
              <Tab key={id} to={id} current={activeTab === id}>
                {tabName(id)}
              </Tab>
            ))}
            {/* admins are named in data/config.toml (server/admin.ts) */}
            {home?.profile.roles.includes("admin") && (
              <Tab to="/admin" current={pathname === "/admin"}>
                Admin
              </Tab>
            )}
          </div>
        </nav>
        <button
          type="button"
          className="header-link jump-button"
          title={editing ? t.jump.label : `${t.jump.label} (Ctrl+K)`}
          aria-label={t.jump.label}
          onClick={() => setJumping(true)}
        >
          <svg
            className="header-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z" />
          </svg>
        </button>
        {!account && (
          <Link
            to="/phigrospp"
            className="btn get-button"
            aria-current={activeTab === "/phigrospp" ? "page" : undefined}
          >
            {t.ppp.get}
          </Link>
        )}
        {home && (
          <div className="player-area">
            <PlayerTag />
          </div>
        )}
        <HeaderLinks />
        {/* in the header, or the router no longer finds the columns to scroll back by their place in the page */}
        {jumping && (
          <Suspense>
            <Jump
              tabs={pages.map((to) => ({ to, label: tabName(to) }))}
              onClose={() => setJumping(false)}
            />
          </Suspense>
        )}
      </header>
    </>
  );
}

export function Page({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className={className ? `app-shell ${className}` : "app-shell"}>
        {children}
      </main>
    </>
  );
}

// without the header: when that's what broke, showing it again would break forever
export function PageError({ error }: { error: unknown }) {
  const t = useT();
  useEffect(() => report("render", error), [error]);
  return (
    <main id="main" className="app-shell">
      <section className="panel">
        <h1 className="panel-title">{t.crashed.title}</h1>
        <p className="meta">{t.crashed.body}</p>
        <button type="button" className="btn" onClick={() => location.reload()}>
          {t.crashed.reload}
        </button>{" "}
        <Link to="/" reloadDocument className="btn btn-ghost">
          {t.tabs.home}
        </Link>
      </section>
    </main>
  );
}

export function SiteFooter() {
  const t = useT();
  const { phigrospp } = useLoaderData({ from: "__root__" });
  return (
    <footer className="site-footer">
      <span className="footer-group">
        <span>
          {t.footer
            .credit("\0")
            .split("\0")
            .map((part, index) =>
              index ? (
                <Fragment key={part}>
                  <a href="https://github.com/ggmolly" target="_blank" rel="noopener noreferrer">
                    ggmolly
                  </a>
                  {part}
                </Fragment>
              ) : (
                part
              ),
            )}
        </span>
        <Link to="/releases">{phigrospp ? `Phigros++ ${phigrospp}` : t.releasesPage.title}</Link>
        <Link to="/roadmap">{t.roadmap.title}</Link>
        <Link to="/punishments">{t.footer.punishments}</Link>
        <a href={DOCS}>{t.footer.docs}</a>
        <Link to="/privacy-policy">{t.footer.privacy}</Link>
        <Link to="/terms">{t.footer.terms}</Link>
        <HeaderLinks />
      </span>
      <span className="footer-group">
        <span>{t.footer.disclaimer}</span>
        <LanguageSwitch />
      </span>
    </footer>
  );
}

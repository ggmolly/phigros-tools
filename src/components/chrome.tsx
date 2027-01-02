import { Link, useLoaderData, useMatches, useRouterState } from "@tanstack/react-router";
import {
  Button,
  ChevronDown,
  Cover,
  cx,
  Overlay,
  OverlayButton,
  OverlayPanel,
  Plate,
  Search,
  Select,
  Tabs,
} from "judgeline";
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
import { ToButton, ToTab } from "./links";
import { Avatar, Section } from "./primitives";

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

const ICON_LINK =
  "flex min-h-11 items-center gap-1.5 px-2 text-dim text-sm transition-colors hover:text-white";

// the star count is fetched by the root loader on the server (src/stars.ts)
function SocialLinks({ className }: { className: string }) {
  const { stars } = useLoaderData({ from: "__root__" });
  const t = useT();
  const format = useFormat();
  return (
    <div className={`flex shrink-0 ${className}`}>
      <a className={ICON_LINK} href={DISCORD} target="_blank" rel="noopener noreferrer">
        <svg className="size-5" viewBox="0 0 24 24" fill="currentColor">
          <title>Discord</title>
          <path d={DISCORD_MARK} />
        </svg>
      </a>
      <a
        className={ICON_LINK}
        href="https://github.com/ggmolly/phigros-tools"
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t.header.github}
      >
        <svg className="size-5" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
        </svg>
        {stars != null && <span>★ {format.number(stars)}</span>}
      </a>
    </div>
  );
}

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
    <Select
      look="box"
      className="w-44 [&_select]:text-sm"
      aria-label={t.header.language}
      value={locale}
      onChange={(event) => isLocale(event.target.value) && setLocale(event.target.value)}
    >
      {LOCALES.map((code) => (
        <option key={code} value={code}>
          {LOCALE_NAME[code]}
        </option>
      ))}
    </Select>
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
    <Link to="/" className="group flex shrink-0 items-end">
      <Cover className="z-1 h-11 w-14">
        <Avatar
          name={document?.profile?.avatar || document?.summary?.avatar || profile.player.avatar}
        />
      </Cover>
      <span className="plate max-w-64 truncate overflow-visible plate-black px-6 py-1.5 text-xl group-hover:text-glow max-md:sr-only">
        {profile.player.name}
      </span>
      <Plate className="-ms-3 -mb-1 plate-white text-ink text-lg max-md:ms-0 max-md:mb-0">
        <span className="sr-only">RKS </span>
        {calculateRanking(records).rankingScore.toFixed(2)}
      </Plate>
    </Link>
  );
}

export function SiteHeader() {
  const { account, home } = useSave();
  const t = useT();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const strip = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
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
    // browsers from before mid 2023 throw when it's already closed
    if ("hidePopover" in menu.current! && menu.current!.matches(":popover-open"))
      menu.current!.hidePopover();
    const box = strip.current!;
    const tab = box.querySelector<HTMLElement>("[aria-current]");
    if (tab) box.scrollLeft = tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2;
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
  // the header says which tab is the current one: the router keeps the page left as current until the next one is
  // loaded, and marks "/" and "/charts" on the pages under them
  const links = (
    <>
      {tabIds.map((id) => (
        <ToTab key={id} to={id} current={activeTab === id}>
          {tabName(id)}
        </ToTab>
      ))}
      {/* admins are named in data/config.toml (server/admin.ts) */}
      {home?.profile.roles.includes("admin") && (
        <ToTab to="/admin" current={pathname === "/admin"}>
          Admin
        </ToTab>
      )}
    </>
  );
  return (
    <>
      <a
        className="absolute -top-16 left-5 z-30 bg-white p-2.5 text-black focus:top-1"
        href="#main"
      >
        {t.tool.skip}
      </a>
      <header className="sticky top-0 z-20 flex h-(--topbar) shrink-0 items-center gap-5 overflow-x-clip bg-linear-to-b from-black/50 to-clear pe-4 backdrop-blur-md [view-transition-name:topbar] max-md:relative max-md:gap-3">
        {/* a narrow screen opens the tabs from a button, a wide one shows them in a row */}
        <div
          ref={strip}
          className="scroll-strip relative min-w-0 max-lg:hidden"
          // or the router gives the strip of the next page the scroll of this one
          data-scroll-restoration-id={`tabs ${activeTab}`}
        >
          <Tabs aria-label={t.tabs.label} className="mx-2 w-max flex-nowrap *:px-3.5 2xl:*:px-6">
            {links}
          </Tabs>
        </div>
        <Overlay>
          <OverlayButton look="glass" className="ms-3 min-w-0 px-4 lg:hidden">
            {shown && <span className="sr-only">{t.tabs.label}</span>}
            <span className="truncate">{shown ? tabName(shown) : t.tabs.label}</span>
            <ChevronDown className="size-4" />
          </OverlayButton>
          <OverlayPanel
            ref={menu}
            role="navigation"
            aria-label={t.tabs.label}
            className="max-h-[calc(100dvh-5rem)] w-120 grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-1 p-3 *:my-0 *:min-h-11"
          >
            {links}
          </OverlayPanel>
        </Overlay>
        <button
          type="button"
          className={`${ICON_LINK} ms-auto shrink-0`}
          title={editing ? t.jump.label : `${t.jump.label} (Ctrl+K)`}
          aria-label={t.jump.label}
          onClick={() => setJumping(true)}
        >
          <Search className="size-5" />
        </button>
        {!account && (
          <ToButton
            to="/phigrospp"
            className="shrink-0 whitespace-nowrap max-md:px-4"
            aria-current={activeTab === "/phigrospp" ? "page" : undefined}
          >
            {t.ppp.get}
          </ToButton>
        )}
        {home && <PlayerTag />}
        <SocialLinks className="max-lg:hidden" />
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

/** What a page holds, as wide as it may be. */
export const PAGE =
  "mx-auto w-[min(102.5rem,100%-1.5rem)] flex-[1_0_auto] overflow-x-clip pt-3 md:w-[min(102.5rem,100%-3rem)] md:pt-4.5";

export function Page({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className={`${PAGE} ${className}`}>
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
    <main id="main" className={PAGE}>
      <Section level={1} title={t.crashed.title}>
        <p className="mb-4 text-dim">{t.crashed.body}</p>
        <div className="flex flex-wrap gap-3 px-1">
          <Button onClick={() => location.reload()}>{t.crashed.reload}</Button>
          <ToButton to="/" reloadDocument look="glass">
            {t.tabs.home}
          </ToButton>
        </div>
      </Section>
    </main>
  );
}

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    /** the class of the footer, which a page sized to the window hides */
    footer?: string;
  }
}

const FOOTER_LINK = "text-white hover:text-glow pointer-coarse:py-2.5";

export function SiteFooter() {
  const t = useT();
  const { phigrospp } = useLoaderData({ from: "__root__" });
  const className = useMatches({ select: (matches) => matches.at(-1)?.staticData.footer });
  return (
    <footer
      className={cx(
        "mx-auto base:flex w-[min(102.5rem,100%-1.5rem)] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1 py-6 text-dim text-sm md:w-[min(102.5rem,100%-3rem)]",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <span>
          {t.footer
            .credit("\0")
            .split("\0")
            .map((part, index) =>
              index ? (
                <Fragment key={part}>
                  <a
                    href="https://github.com/ggmolly"
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${FOOTER_LINK} underline underline-offset-2`}
                  >
                    ggmolly
                  </a>
                  {part}
                </Fragment>
              ) : (
                part
              ),
            )}
        </span>
        <Link to="/releases" className={FOOTER_LINK}>
          {phigrospp ? `Phigros++ ${phigrospp}` : t.releasesPage.title}
        </Link>
        <Link to="/roadmap" className={FOOTER_LINK}>
          {t.roadmap.title}
        </Link>
        <Link to="/punishments" className={FOOTER_LINK}>
          {t.footer.punishments}
        </Link>
        <a href={DOCS} className={FOOTER_LINK}>
          {t.footer.docs}
        </a>
        <Link to="/privacy-policy" className={FOOTER_LINK}>
          {t.footer.privacy}
        </Link>
        <Link to="/terms" className={FOOTER_LINK}>
          {t.footer.terms}
        </Link>
        <SocialLinks className="lg:hidden" />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <span>{t.footer.disclaimer}</span>
        <LanguageSwitch />
      </div>
    </footer>
  );
}

/** What a page is, what it's for, and where else to go from it. */
export function PageHead({
  title,
  intro,
  children,
}: {
  title: ReactNode;
  intro?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-3xl">
        <h1 className="wrap-break-word text-3xl sm:text-4xl">{title}</h1>
        {intro && <p className="mt-1 text-dim">{intro}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2 px-2">{children}</div>}
    </div>
  );
}

import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  ScriptOnce,
  Scripts,
  useRouterState,
} from "@tanstack/react-router";
import { Toaster } from "judgeline";
import type { CSSProperties } from "react";
import { useEffect } from "react";
import { Backdrop, Page, SiteFooter } from "../components/chrome";
import { ToText } from "../components/links";
import { Section } from "../components/primitives";
import saira from "../fonts/Saira.woff2?url";
import { game } from "../game";
import { getHome } from "../home";
import { getTimeZone, I18nProvider, useT } from "../i18n";
import { LOCALE_COOKIE, LOCALES, type Locale, toLanguage } from "../i18n/locales";
import { fogStyle } from "../palettes";
import { getVersion } from "../releases";
import { watchErrors } from "../report";
import { SaveProvider } from "../save-context";
import { headT, pageMeta, SITE_NAME } from "../seo";
import { getStars } from "../stars";
import stylesheet from "../style.css?url";

// our goal is just to know if we have users, we don't want to track them
function Analytics() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // each step of /phigrospp is told apart by its answers
  const answers = useRouterState({
    select: (s) => (s.location.pathname === "/phigrospp" ? s.location.searchStr : ""),
  });
  useEffect(watchErrors, []);
  useEffect(() => {
    const host = document.referrer && new URL(document.referrer).hostname;
    const referrer = host && host !== location.hostname ? host : null;
    fetch("/api/beacon", {
      method: "POST",
      headers: { "content-type": "application/json" },
      keepalive: true,
      body: JSON.stringify({ path: pathname + answers, referrer }),
    }).catch(() => undefined);
  }, [pathname, answers]);
  return null;
}

// shown once a page takes a moment to load (styles/motion.css). last in the page: the router finds the columns to scroll
// back by their place in it
function LoadingBar() {
  const loading = useRouterState({ select: (s) => s.isLoading });
  const t = useT();
  return (
    loading && <div className="loading-bar" role="progressbar" aria-label={t.player.loading} />
  );
}

// the save is loaded here so it survives following a song link and coming back
function Root() {
  const { locale, timeZone, home } = Route.useLoaderData();
  return (
    <I18nProvider locale={locale} timeZone={timeZone}>
      <SaveProvider home={home}>
        <Backdrop />
        <Analytics />
        <Outlet />
        <SiteFooter />
        <Toaster />
        <LoadingBar />
      </SaveProvider>
    </I18nProvider>
  );
}

export const Route = createRootRouteWithContext<{ i18n: { locale: Locale } }>()({
  // rendered with the page and never refetched on client navigation. the language comes from the URL
  // prefix (router.tsx), so switching it loads the other prefix
  loader: async ({ context }) => {
    const [stars, timeZone, home, phigrospp] = await Promise.all([
      getStars().catch(() => null),
      getTimeZone(),
      getHome().catch(() => null),
      getVersion().catch(() => null),
    ]);
    return { stars, locale: context.i18n.locale, timeZone, home, phigrospp };
  },
  staleTime: Number.POSITIVE_INFINITY,
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        // sizes are in rem, so the page can follow the system's text size (Chrome on Android)
        { name: "text-scale", content: "scale" },
        { name: "game", content: game().version },
        ...pageMeta({
          title: SITE_NAME,
          description: t.seo.siteDescription,
          path: "/",
          locale,
        }),
      ],
      links: [
        {
          rel: "preload",
          href: `/game.json?v=${game().version}`,
          as: "fetch",
          crossOrigin: "anonymous",
        },
        {
          rel: "preload",
          href: saira,
          as: "font",
          type: "font/woff2",
          crossOrigin: "anonymous",
        },
        { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
        { rel: "stylesheet", href: stylesheet },
      ],
    };
  },
  shellComponent: ({ children }) => <Shell>{children}</Shell>,
  component: Root,
  notFoundComponent: NotFound,
});

function Shell({ children }: { children: React.ReactNode }) {
  const { locale } = Route.useLoaderData();
  return (
    // the default fog is set inline so the first paint already has it
    <html lang={locale} style={fogStyle() as CSSProperties}>
      <head>
        {locale === "en" && (
          <ScriptOnce>{`(${toLanguage})(${JSON.stringify(LOCALES)},"${LOCALE_COOKIE}")`}</ScriptOnce>
        )}
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function NotFound() {
  const t = useT();
  return (
    <Page>
      <Section level={1} title={t.notFound.title}>
        <p className="text-dim">
          {t.notFound.body} <ToText to="/">{t.notFound.openSave}</ToText> {t.notFound.or}{" "}
          <ToText to="/charts">{t.notFound.browseCharts}</ToText>.
        </p>
      </Section>
    </Page>
  );
}

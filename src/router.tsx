import { createRouter } from "@tanstack/react-router";
import { PageError } from "./components/chrome";
import { type Locale, splitLocale, withLocale } from "./i18n/locales";
import { routeTree } from "./routeTree.gen";

// docs.phigros.tools and chartreux.phigros.tools (docs.localhost...) show /docs and /chartreux from their root
const HOST = /^(docs|chartreux)\./;
const COLUMNS = ".table-scroll, .chart-stats-scroll, .song-main, .song-scroll, .mod-side";

// the language prefix is taken off every incoming URL and put back on every link, so routes never see it
export function getRouter() {
  const i18n: { locale: Locale } = { locale: "en" };
  return createRouter({
    routeTree,
    context: { i18n },
    defaultErrorComponent: PageError,
    defaultPreload: "intent",
    // the pointer crossing a list doesn't load the page of each row it passes over
    defaultPreloadDelay: 150,
    scrollRestoration: true,
    // columns two pages have in common would keep the scroll of the page left. a selector alone finds only the first,
    // and a chart page has six
    scrollToTopSelectors: Array.from(
      { length: 6 },
      (_, index) => () => document.querySelectorAll(COLUMNS)[index],
    ),
    // a new page wipes in (styles/motion.css), a search or a filter changing the address doesn't
    defaultViewTransition: { types: ({ pathChanged }) => pathChanged && ["page"] },
    rewrite: {
      input: ({ url }) => {
        const page = HOST.exec(url.hostname)?.[1];
        if (page) {
          i18n.locale = "en";
          url.pathname = `/${page}${url.pathname.replace(/\/$/, "")}`;
          return url;
        }
        const { locale, path } = splitLocale(url.pathname);
        i18n.locale = locale;
        url.pathname = path;
        return url;
      },
      output: ({ url }) => {
        const page = HOST.exec(url.hostname)?.[1];
        if (page && `${url.pathname}/`.startsWith(`/${page}/`)) {
          url.pathname = url.pathname.slice(page.length + 1) || "/";
          return url;
        }
        // any other page of the site is on its own host
        if (page) {
          url.host = url.host.slice(page.length + 1);
          if (url.hostname !== "localhost") url.protocol = "https:";
        }
        url.pathname = withLocale(url.pathname, i18n.locale);
        return url;
      },
    },
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
  interface HistoryState {
    profile?: string;
  }
}

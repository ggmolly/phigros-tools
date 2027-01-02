import { LOCALES, type Locale, withLocale } from "./i18n/locales";
import { messagesOf } from "./i18n/messages";
import { SITE } from "./site";

export { SITE };
// the app's /docs pages on their own host (router.tsx)
export const DOCS = "https://docs.phigros.tools";
export const DOCS_NAME = "Phigros++ docs";
export const DOCS_ABOUT =
  "Make mods for Phigros++ in Lua, from a first mod on your device to one players install from the game, with every function of the API.";
export const DISCORD = "https://discord.gg/SY377cGuAn";
export const SITE_NAME = "Phigros Tools";

export const localeUrl = (path: string, locale: Locale) => `${SITE}${withLocale(path, locale)}`;

// head() runs outside React, so the language comes from the router context
export const headT = (match: { context: { i18n: { locale: Locale } } }) => ({
  locale: match.context.i18n.locale,
  t: messagesOf(match.context.i18n.locale),
});

// x-default is English, whose bare URL redirects readers to their own language
// a page made mostly of catalog data is only offered in English, see `englishOnlyMeta`
export function pageLinks(path: string, locale: Locale, englishOnly = false) {
  const canonical = { rel: "canonical", href: localeUrl(path, locale) };
  if (englishOnly) return [canonical];
  return [
    canonical,
    ...LOCALES.map((code) => ({ rel: "alternate", hrefLang: code, href: localeUrl(path, code) })),
    { rel: "alternate", hrefLang: "x-default", href: localeUrl(path, "en") },
  ];
}

// song pages are the same numbers in every language: 12 copies of ~330 left Google crawling almost none of them
export const englishOnlyMeta = (locale: Locale) =>
  locale === "en" ? [] : [{ name: "robots", content: "noindex" }];

// listed once in English with hreflang alternates: listing every language made Google leave most of the site
// uncrawled
export function sitemapEntry(path: string, lastmod: string, englishOnly = false) {
  const alternates = englishOnly
    ? []
    : [
        ...LOCALES.map((locale) => [locale, localeUrl(path, locale)]),
        ["x-default", localeUrl(path, "en")],
      ];
  const links = alternates.map(
    ([lang, href]) => `\n    <xhtml:link rel="alternate" hreflang="${lang}" href="${href}"/>`,
  );
  return `  <url>\n    <loc>${localeUrl(path, "en")}</loc>\n    <lastmod>${lastmod}</lastmod>${links.join("")}\n  </url>`;
}

export const sitemap = (entries: string[]) =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join("\n")}\n</urlset>\n`,
    {
      headers: {
        "content-type": "application/xml; charset=utf-8",
        "cache-control": "public, max-age=3600",
      },
    },
  );

interface Image {
  url: string;
  width: number;
  height: number;
  alt: string;
}

// the home page's is made by scripts/build-site-og.ts, the others show what their page holds (server/pages.ts). chat
// apps keep an image for as long as its address stays the same, so it changes with the day
export const pageImage = (path: string, locale: Locale, alt: string): Image => ({
  url:
    path === "/"
      ? `${SITE}/og.png`
      : `${SITE}/og/page${withLocale(path, locale)}.png?${new Date().toISOString().slice(0, 10)}`,
  width: 1200,
  height: 630,
  alt: path === "/" ? messagesOf(locale).seo.siteImageAlt : alt,
});

// CJK sentences run on without spaces
export const joinSentences = (parts: unknown[], locale: Locale) =>
  parts.filter(Boolean).join(/^(zh|ja)/.test(locale) ? "" : " ");

// og:locale wants a territory
const OG_LOCALE: Record<Locale, string> = {
  en: "en_US",
  fr: "fr_FR",
  es: "es_ES",
  it: "it_IT",
  de: "de_DE",
  zh: "zh_CN",
  "zh-Hant": "zh_TW",
  ja: "ja_JP",
  ko: "ko_KR",
  vi: "vi_VN",
  id: "id_ID",
  ms: "ms_MY",
};

interface PageMeta {
  title: string;
  description: string;
  path: string;
  locale: Locale;
  image?: Image;
  themeColor?: string;
  type?: "website" | "music.song";
  noindex?: boolean;
  // the docs are on a host of their own
  site?: string;
  url?: string;
}

// child routes' tags replace the root's by name, so each page passes all of them. og:title has no site name,
// previews already show og:site_name. the default theme color is bright enough for a Discord embed's stripe
export function pageMeta({
  title,
  description,
  path,
  locale,
  image = pageImage(path, locale, title),
  themeColor = "#8fdcff",
  type = "website",
  noindex = false,
  site = SITE_NAME,
  url = localeUrl(path, locale),
}: PageMeta) {
  return [
    { title: title === site ? title : `${title} · ${site}` },
    { name: "description", content: description },
    { name: "theme-color", content: themeColor },
    { property: "og:site_name", content: site },
    { property: "og:type", content: type },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:url", content: url },
    { property: "og:locale", content: OG_LOCALE[locale] },
    { property: "og:image", content: image.url },
    { property: "og:image:width", content: String(image.width) },
    { property: "og:image:height", content: String(image.height) },
    { property: "og:image:alt", content: image.alt },
    { name: "twitter:card", content: "summary_large_image" },
    ...(noindex ? [{ name: "robots", content: "noindex" }] : []),
  ];
}

export const pageHead = (meta: PageMeta) => ({
  meta: pageMeta(meta),
  links: pageLinks(meta.path, meta.locale),
});

// "<" is escaped so the JSON can't close the script tag
export function jsonLd(data: object) {
  return {
    type: "application/ld+json",
    children: JSON.stringify({ "@context": "https://schema.org", ...data }).replace(
      /</g,
      "\\u003c",
    ),
  };
}

export function breadcrumbs(trail: [name: string, path: string][], locale: Locale) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: trail.map(([name, path], index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: localeUrl(path, locale),
    })),
  };
}

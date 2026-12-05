export const LOCALES = [
  "en",
  "fr",
  "es",
  "it",
  "de",
  "zh",
  "zh-Hant",
  "ja",
  "ko",
  "vi",
  "id",
  "ms",
] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_COOKIE = "lang";

export const LOCALE_NAME: Record<Locale, string> = {
  en: "English",
  fr: "Français",
  es: "Español",
  it: "Italiano",
  de: "Deutsch",
  zh: "简体中文",
  "zh-Hant": "繁體中文",
  ja: "日本語",
  ko: "한국어",
  vi: "Tiếng Việt",
  id: "Bahasa Indonesia",
  ms: "Bahasa Melayu",
};

export const isLocale = (value: unknown): value is Locale =>
  typeof value === "string" && (LOCALES as readonly string[]).includes(value);

// runs inline as the page's first script, so it must not use anything from outside the function
export function toLanguage(locales: readonly string[], cookie: string) {
  if (location.hostname.startsWith("docs.")) return;
  const chosen = document.cookie.match(`(?:^|; )${cookie}=([^;]*)`)?.[1];
  let locale = chosen && locales.includes(chosen) ? chosen : undefined;
  for (const tag of locale ? [] : navigator.languages) {
    const [base = "", ...rest] = tag.toLowerCase().split("-");
    // Taiwan, Hong Kong and Macau read Traditional Chinese, as does any tag that says so
    if (base === "zh" && rest.some((part) => ["hant", "tw", "hk", "mo"].includes(part)))
      locale = "zh-Hant";
    else if (locales.includes(base)) locale = base;
    if (locale) break;
  }
  const { pathname, search, hash } = location;
  if (locale && locale !== "en")
    location.replace(`/${locale}${pathname === "/" ? "" : pathname}${search}${hash}`);
}

export const localePrefix = (locale: Locale) => (locale === "en" ? "" : `/${locale}`);

export function splitLocale(pathname: string): { locale: Locale; path: string } {
  const [, first = "", ...rest] = pathname.split("/");
  return isLocale(first) && first !== "en"
    ? { locale: first, path: `/${rest.join("/")}` }
    : { locale: "en", path: pathname };
}

export const withLocale = (path: string, locale: Locale) =>
  `${localePrefix(locale)}${path === "/" && locale !== "en" ? "" : path}`;

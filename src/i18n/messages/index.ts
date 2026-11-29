import type { Locale } from "../locales";
import { en } from "./en";

/** English is the reference: every other language must have the same keys and shapes. */
export type Messages = typeof en;

// each other language is a file of its own: the server loads them all, a page only its own before it hydrates
// (src/client.tsx)
const LOAD: Record<Exclude<Locale, "en">, () => Promise<Messages>> = {
  fr: () => import("./fr").then((file) => file.fr),
  es: () => import("./es").then((file) => file.es),
  it: () => import("./it").then((file) => file.it),
  de: () => import("./de").then((file) => file.de),
  zh: () => import("./zh").then((file) => file.zh),
  "zh-Hant": () => import("./zh-hant").then((file) => file.zhHant),
  ja: () => import("./ja").then((file) => file.ja),
  ko: () => import("./ko").then((file) => file.ko),
  vi: () => import("./vi").then((file) => file.vi),
  id: () => import("./id").then((file) => file.id),
  ms: () => import("./ms").then((file) => file.ms),
};
const loaded: Partial<Record<Locale, Messages>> = { en };

export async function loadMessages(locale: Locale) {
  if (locale !== "en") loaded[locale] ??= await LOAD[locale]();
}

/** A language's messages, English until they're loaded. */
export const messagesOf = (locale: Locale): Messages => loaded[locale] ?? en;

if (typeof window === "undefined")
  await Promise.all(Object.keys(LOAD).map((locale) => loadMessages(locale as Locale)));

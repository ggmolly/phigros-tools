import { defineHandler, getRouterParam } from "nitro/h3";
import { splitLocale } from "../../../../src/i18n/locales";
import { renderPageCard } from "../../../cards/pages";
import { siteFile, unescaped } from "../../../files";
import { pngResponse } from "../../../page";
import { pageShown } from "../../../pages";

// the card of a page's link previews, under its own address in its own language: <path>.png, the site's for a page
// without one
export default defineHandler(async (event) => {
  const asked = `/${unescaped(getRouterParam(event, "path") ?? "").replace(/\.png$/, "")}`;
  const { locale, path } = splitLocale(asked);
  const shown = await pageShown(path.slice(1), locale);
  return pngResponse(
    shown ? await renderPageCard(shown) : await Bun.file(siteFile("/og.png")!).bytes(),
  );
});

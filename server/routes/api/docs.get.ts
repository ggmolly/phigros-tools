import { defineHandler, getQuery } from "nitro/h3";
import { docs, pages } from "../../docs";
import { or404 } from "../../page";

// the docs' groups and names, or ?page=<path> the page at that path
export default defineHandler((event) => {
  const { page } = getQuery(event);
  if (page === undefined) return docs;
  const path = String(page);
  return or404(Object.hasOwn(pages, path) && pages[path]);
});

import { createCsrfMiddleware, createStart } from "@tanstack/react-start";
import { DOCS, SITE } from "./seo";

// the hosts the app is served on (router.tsx)
const ORIGINS = [SITE, DOCS, "https://chartreux.phigros.tools"];

// Safari before 16.4 sends no Sec-Fetch-Site, so where its request comes from is compared instead. behind Caddy the
// server sees http:// urls, which only match a local run's pages
export const startInstance = createStart(() => ({
  requestMiddleware: [
    createCsrfMiddleware({
      filter: ({ handlerType }) => handlerType === "serverFn",
      origin: (origin, { request }) =>
        ORIGINS.includes(origin) || origin === new URL(request.url).origin,
    }),
  ],
}));

import "./polyfill";
import { StartClient } from "@tanstack/react-start/client";
import { StrictMode, startTransition } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { setGame } from "./game";
import type { Locale } from "./i18n/locales";
import { loadMessages } from "./i18n/messages";
import { report } from "./report";

// the game's data isn't bundled (server/game.ts), the page names the version it was rendered with
const version = document.querySelector<HTMLMetaElement>('meta[name="game"]')!.content;
const [known] = await Promise.all([
  fetch(`/game.json?v=${version}`).then((response) => response.json()),
  loadMessages(document.documentElement.lang as Locale),
]);
setGame(known);

const app = (
  <StrictMode>
    <StartClient />
  </StrictMode>
);
startTransition(() => {
  // a page kept from before a game update can't be hydrated with the newer data, so it's drawn again
  if (known.version !== version) createRoot(document).render(app);
  else
    hydrateRoot(document, app, {
      onRecoverableError: (error, { componentStack }) => {
        console.error(error, componentStack);
        report("render", error, componentStack);
      },
    });
});

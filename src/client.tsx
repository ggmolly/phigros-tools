import { StartClient } from "@tanstack/react-start/client";
import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { setGame } from "./game";
import type { Locale } from "./i18n/locales";
import { loadMessages } from "./i18n/messages";

// the game's data isn't bundled, so the updater changes it without a deploy (server/game.ts). the page names the
// version it was rendered with, which the root route preloads
const version = document.querySelector<HTMLMetaElement>('meta[name="game"]')!.content;
const [known] = await Promise.all([
  fetch(`/game.json?v=${version}`).then((response) => response.json()),
  loadMessages(document.documentElement.lang as Locale),
]);
setGame(known);

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
  );
});

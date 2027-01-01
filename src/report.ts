import { AppError } from "./i18n/errors";

// sends what broke and on which page, never what the page holds, and only for the site's own code
const MOST = 5;
const told = new Set<string>();

type Kind = "error" | "promise" | "render";

// `components` is where React was in the page, which the error's own stack doesn't say
export function report(kind: Kind, error: unknown, components = "") {
  if (!(error instanceof Error) || error instanceof AppError || error.name === "AbortError") return;
  const stack = error.stack ?? "";
  // skips extension scripts, dropped requests and transitions skipped in hidden tabs, the site can't fix them
  if (
    !stack.includes(`${location.origin}/assets/`) ||
    /fetch|network|load failed|transition was skipped/i.test(error.message)
  )
    return;
  if (told.size >= MOST || told.has(error.message)) return;
  told.add(error.message);
  fetch("/api/errors", {
    method: "POST",
    headers: { "content-type": "application/json" },
    keepalive: true,
    body: JSON.stringify({
      kind,
      message: error.message,
      stack: (stack + components).slice(0, 4000),
      path: location.pathname,
    }),
  }).catch(() => undefined);
}

export function watchErrors() {
  window.addEventListener("error", (event) => report("error", event.error));
  window.addEventListener("unhandledrejection", (event) => report("promise", event.reason));
}

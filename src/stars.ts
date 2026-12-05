import { createServerFn } from "@tanstack/react-start";

const REPO = "ggmolly/phigros-tools";
const TTL_MS = 60 * 60 * 1000; // 1h

let cache: { stars: Promise<number | null>; at: number } | undefined;

// fetched once an hour, the last known count (or null) is kept while GitHub doesn't answer
export const getStars = createServerFn({ method: "GET" }).handler((): Promise<number | null> => {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.stars;
  const last = cache?.stars ?? Promise.resolve(null);
  const stars = fetch(`https://api.github.com/repos/${REPO}`, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "phigros.tools" },
    signal: AbortSignal.timeout(3000),
  })
    .then(async (response) =>
      response.ok
        ? ((await response.json()) as { stargazers_count: number }).stargazers_count
        : last,
    )
    .catch(() => last);
  cache = { stars, at: Date.now() };
  return stars;
});

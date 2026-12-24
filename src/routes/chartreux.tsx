import { createFileRoute, Link } from "@tanstack/react-router";
import { type CSSProperties, useEffect, useState } from "react";
import * as v from "valibot";
import { format, getRuns, INKS, isLive, left, RUNS_PATH, TABS } from "../chartreux";
import { Metrics } from "../components/chartreux";
import { useLiveData } from "../live";
import styles from "../styles/chartreux.css?url";
import { topics } from "../topics";

const text = v.fallback(v.optional(v.string()), undefined);
const listed = v.fallback(v.optional(v.picklist(Object.values(TABS).flat())), undefined);

// the training runs of chartreux, on their own host (src/router.tsx) and in English only
// `runs` are the ones ticked: a run keeps its place in the list, so its colour, until it's unticked
export const Route = createFileRoute("/chartreux")({
  validateSearch: v.object({ runs: text, part: listed, open: text }),
  loader: () => getRuns(),
  staleTime: Number.POSITIVE_INFINITY,
  head: () => ({
    meta: [{ title: "chartreux" }, { name: "robots", content: "noindex" }],
    links: [{ rel: "stylesheet", href: styles }],
  }),
  component: Chartreux,
});

function Chartreux() {
  const runs = useLiveData({ path: RUNS_PATH, topics: [topics.chartreux] }, Route.useLoaderData());
  const { runs: picked, part = "loss", open } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [byLoss, setByLoss] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const go = (search: { runs?: string; open?: string }) =>
    navigate({ search: (old) => ({ ...old, ...search }), replace: true, resetScroll: false });
  const places = picked?.split(",") ?? runs.slice(0, 3).map((run) => run.name);
  const tick = (name: string) => {
    const place = places.indexOf(name);
    const free = places.indexOf("");
    if (place >= 0) places[place] = "";
    else places[free < 0 ? places.length : free] = name;
    go({ runs: places.join() });
  };
  const ticked = places.flatMap((name, place) => {
    const run = runs.find((each) => each.name === name);
    return run ? { ...run, ink: INKS[place % INKS.length]!, live: isLive(run, now) } : [];
  });
  const live = runs.find((run) => isLive(run, now));
  const [tab, parts] = Object.entries(TABS).find(([, each]) => each.includes(part))!;

  return (
    <main className="screen">
      {live && <i className="progress" style={{ width: `${(100 * live.step) / live.steps}%` }} />}
      <div className="slope">
        <section className="list" aria-label="Runs">
          <button type="button" className="sort" onClick={() => setByLoss(!byLoss)}>
            <p>
              <small>Sort by</small>
              {byLoss ? "Validation loss" : "Latest"}
            </p>
            <small>Best val loss</small>
          </button>
          <ul>
            {(byLoss
              ? runs.toSorted((a, b) => (a.best ?? Infinity) - (b.best ?? Infinity))
              : runs
            ).map((run) => (
              <li key={run.name}>
                <label
                  className="run"
                  style={
                    { "--ink": ticked.find((each) => each.name === run.name)?.ink } as CSSProperties
                  }
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={places.includes(run.name)}
                    onChange={() => tick(run.name)}
                  />
                  <p>
                    {run.name}
                    <small>
                      {isLive(run, now)
                        ? `${format(run.step / run.steps, true)}, ${left(run)} left`
                        : `${run.size ? `${run.size} parameters, ` : ""}${format(run.step)} steps`}
                    </small>
                  </p>
                  {run.best !== null && <b>{run.best.toFixed(3)}</b>}
                </label>
              </li>
            ))}
          </ul>
        </section>

        <nav className="chapters" aria-label="Metrics">
          {Object.entries(TABS).map(([name, [first]]) => (
            <Link
              key={name}
              to="."
              search={(old) => ({ ...old, part: first })}
              replace
              aria-current={name === tab || undefined}
            >
              <b>{name}</b>
            </Link>
          ))}
        </nav>

        <Metrics runs={ticked} part={part} open={open} onOpen={(name) => go({ open: name })} />

        {parts.length > 1 && (
          <nav className="parts" aria-label={tab}>
            {parts.map((name) => {
              const [, set, kind] = /^(.+) (loss|accuracy)/.exec(name) ?? [];
              return (
                <Link
                  key={name}
                  to="."
                  search={(old) => ({ ...old, part: name })}
                  replace
                  aria-current={name === part || undefined}
                >
                  <b>
                    {set ?? name.replace(" by layer", "")}
                    <small>{kind}</small>
                  </b>
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </main>
  );
}

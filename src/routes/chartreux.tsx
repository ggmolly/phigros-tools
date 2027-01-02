import { createFileRoute } from "@tanstack/react-router";
import { cx, List, ListItem, Tabs } from "judgeline";
import { type ReactNode, useEffect, useState } from "react";
import * as v from "valibot";
import { format, getRuns, INKS, isLive, left, RUNS_PATH, TABS } from "../chartreux";
import { Metrics } from "../components/chartreux";
import { ToTab } from "../components/links";
import { useLiveData } from "../live";
import styles from "../styles/chartreux.css?url";
import { topics } from "../topics";

const text = v.fallback(v.optional(v.string()), undefined);
const listed = v.fallback(v.optional(v.picklist(Object.values(TABS).flat())), undefined);

// the training runs of chartreux, on their own host (src/router.tsx) and in English only
// `runs` are the ones ticked: a run keeps its place in the list, so its color, until it's unticked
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

// a white tile, blue once picked, as the levels of a song
const TILE =
  "plate-white my-0 min-h-12 current:-my-1.5 max-w-44 flex-none px-5 whitespace-normal! text-center text-ink leading-tight hover:not-current:text-hd! current:plate-hd! current:text-white! current:text-lg!";

const STAYS = "current:sticky current:inset-x-0 current:z-1";

// tabs that scroll sideways when there are too many, the one shown staying in sight
function Strip({
  label,
  className,
  tabs,
  children,
}: {
  label: string;
  className: string;
  tabs?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx("scroll-strip -mx-4 px-4 lg:upright", className)}>
      <Tabs aria-label={label} className={cx("w-max flex-nowrap", tabs)}>
        {children}
      </Tabs>
    </div>
  );
}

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
    <main className="relative overflow-x-clip lg:@container-size lg:h-dvh lg:min-h-136 lg:overflow-clip">
      {live && (
        <i
          className="fixed start-0 top-0 z-2 h-2 border-white border-e-2 bg-[#919191]/88 transition-[width] duration-1000 ease-linear lg:absolute"
          style={{ width: `${(100 * live.step) / live.steps}%` }}
        />
      )}
      {/* one slanted box on a desktop, where what it holds is put upright again. a phone is too narrow to lean whole */}
      <div className="grid grid-cols-1 gap-5 px-4 pt-7 pb-24 lg:slanted lg:absolute lg:inset-x-[12.5cqh] lg:inset-y-0 lg:grid-cols-[clamp(17rem,27vw,26rem)_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)_7rem] lg:gap-x-10 lg:p-0">
        <section
          className="-mx-4 flex min-h-0 flex-col bg-black/35 max-lg:order-last lg:row-span-3 lg:mx-0"
          aria-label="Runs"
        >
          <button
            type="button"
            className="flex shrink-0 items-end justify-between bg-black/50 px-8 pt-5 pb-3.5 text-start text-xl leading-tight hover:text-glow focus-visible:-outline-offset-2 lg:ps-8 lg:pe-6"
            onClick={() => setByLoss(!byLoss)}
          >
            <span className="lg:upright">
              <small className="block text-dim text-sm">Sort by</small>
              {byLoss ? "Validation loss" : "Latest"}
            </span>
            <small className="text-dim text-sm lg:upright">Best val loss</small>
          </button>
          {/* wider than its rows, as the edge it cuts at has no antialiasing */}
          <List className="min-h-0 flex-1 transform-none! gap-1 px-6 pt-4 pb-24 [scrollbar-width:none] max-lg:overflow-visible! lg:-mx-8 lg:px-8">
            {(byLoss
              ? runs.toSorted((a, b) => (a.best ?? Infinity) - (b.best ?? Infinity))
              : runs
            ).map((run) => {
              const ink = ticked.find((each) => each.name === run.name)?.ink;
              return (
                <ListItem
                  key={run.name}
                  className={cx(
                    "transition-[height,margin,background-color] duration-350 ease-enter has-focus-visible:outline-2 has-focus-visible:outline-glow max-lg:slanted",
                    ink ? "-me-4 h-20 bg-black/84" : "h-12 hover:bg-white/15",
                  )}
                >
                  <label
                    className={cx(
                      "flex h-full cursor-pointer items-center justify-between ps-6 lg:ps-8",
                      ink ? "pe-7" : "pe-3",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={places.includes(run.name)}
                      onChange={() => tick(run.name)}
                    />
                    <span
                      className={cx(
                        "upright leading-tight transition-[font-size] duration-350 ease-enter",
                        ink ? "text-2xl" : "text-xl",
                      )}
                    >
                      {run.name}
                      {ink && (
                        <small className="block text-dim text-xs">
                          {isLive(run, now)
                            ? `${format(run.step / run.steps, true)}, ${left(run)} left`
                            : `${run.size ? `${run.size} parameters, ` : ""}${format(run.step)} steps`}
                        </small>
                      )}
                    </span>
                    {run.best !== null && (
                      <span
                        className={cx(
                          "-my-1 grid w-22 shrink-0 place-items-center self-stretch text-2xl transition-colors",
                          ink ? "text-black" : "font-light",
                        )}
                        style={{ backgroundColor: ink }}
                      >
                        <span className="upright">{run.best.toFixed(3)}</span>
                      </span>
                    )}
                  </label>
                </ListItem>
              );
            })}
          </List>
        </section>

        <Strip label="Metrics" className="lg:mt-3" tabs="min-w-full px-0 lg:min-h-17">
          {Object.entries(TABS).map(([name, [first]]) => (
            <ToTab
              key={name}
              to="."
              search={(old) => ({ ...old, part: first })}
              replace
              current={name === tab}
              className={cx("flex-1", STAYS)}
            >
              {name}
            </ToTab>
          ))}
        </Strip>

        <Metrics runs={ticked} part={part} open={open} onOpen={(name) => go({ open: name })} />

        {parts.length > 1 && (
          <Strip label={tab} className="lg:self-start" tabs="plate-clear px-0">
            {parts.map((name) => {
              const [, set, kind] = /^(.+) (loss|accuracy)/.exec(name) ?? [];
              return (
                <ToTab
                  key={name}
                  to="."
                  search={(old) => ({ ...old, part: name })}
                  replace
                  current={name === part}
                  className={cx(TILE, STAYS)}
                >
                  <span>
                    {set ?? name.replace(" by layer", "")}
                    {kind && <small className="block text-sm">{kind}</small>}
                  </span>
                </ToTab>
              );
            })}
          </Strip>
        )}
      </div>
    </main>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import * as v from "valibot";
import { Page } from "../components/chrome";
import { PlayerTag } from "../components/plays";
import { By, TableHead } from "../components/primitives";
import { useFormat, useT } from "../i18n";
import { useLiveData } from "../live";
import { getPunishments, PLACES, PUNISHMENTS_PATH, permanent } from "../punishments";
import { headT, pageHead } from "../seo";
import { topics } from "../topics";

export const Route = createFileRoute("/punishments")({
  validateSearch: v.object({ on: v.fallback(v.optional(v.picklist(PLACES)), undefined) }),
  loader: () => getPunishments(),
  head: ({ match }) => {
    const { locale, t } = headT(match);
    // players are named, as on their own unindexed pages
    return pageHead({
      title: t.punishments.title,
      description: t.punishments.description,
      path: "/punishments",
      locale,
      noindex: true,
    });
  },
  component: Punishments,
});

function Punishments() {
  const t = useT();
  const format = useFormat();
  const { on } = Route.useSearch();
  const all = useLiveData(
    { path: PUNISHMENTS_PATH, topics: [topics.ranking, topics.punishments] },
    Route.useLoaderData() ?? [],
  );
  const shown = on ? all.filter((punishment) => punishment.on === on) : all;
  const names = { game: t.punishments.game, discord: "Discord" };
  return (
    <Page>
      <div className="leaderboard-head">
        <div>
          <h1>{t.punishments.title}</h1>
          {on !== "discord" && <p className="ppp-cta">{t.punishments.intro}</p>}
          {on !== "game" && <p className="ppp-cta">{t.punishments.discordIntro}</p>}
        </div>
      </div>
      <nav className="seg" aria-label={t.punishments.title}>
        {[undefined, ...PLACES].map((place) => (
          <Link
            key={place ?? "all"}
            to="/punishments"
            search={{ on: place }}
            replace
            resetScroll={false}
            className="seg-option"
            activeOptions={{ exact: true }}
            aria-current={place === on ? "page" : undefined}
          >
            {place ? names[place] : t.common.all}
            <small>
              {place ? all.filter((punishment) => punishment.on === place).length : all.length}
            </small>
          </Link>
        ))}
      </nav>
      <section className="panel">
        {shown.length ? (
          <div className="chart-stats-scroll">
            <table className="song-diff-table">
              <TableHead
                names={[
                  t.punishments.user,
                  t.punishments.kind,
                  t.punishments.why,
                  t.punishments.given,
                  t.punishments.ends,
                  t.punishments.status,
                ]}
              />
              <tbody>
                {shown.map((punishment) => (
                  <tr key={`${punishment.on} ${punishment.id}`}>
                    <td className={punishment.state === "active" ? "punished" : undefined}>
                      {punishment.on === "game" ? (
                        <PlayerTag player={punishment.player} />
                      ) : (
                        <By by={punishment} />
                      )}
                    </td>
                    <td>{punishment.kind === "ban" ? t.punishments.ban : t.punishments.timeout}</td>
                    <td>{punishment.message || t.punishments.noReason}</td>
                    <td>{format.date(punishment.created)}</td>
                    <td>
                      {permanent(punishment)
                        ? t.punishments.permanent
                        : format.date(punishment.expires)}
                    </td>
                    <td>
                      <span className={`status punishment-${punishment.state}`}>
                        {t.punishments.state[punishment.state]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="meta">{t.punishments.empty}</p>
        )}
      </section>
    </Page>
  );
}

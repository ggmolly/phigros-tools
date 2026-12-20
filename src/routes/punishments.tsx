import { createFileRoute } from "@tanstack/react-router";
import { Page } from "../components/chrome";
import { PlayerTag } from "../components/plays";
import { TableHead } from "../components/primitives";
import { useFormat, useT } from "../i18n";
import { useLiveData } from "../live";
import { getPunishments, PUNISHMENTS_PATH, permanent } from "../punishments";
import { headT, pageHead } from "../seo";
import { topics } from "../topics";

export const Route = createFileRoute("/punishments")({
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
  const bans = useLiveData(
    { path: PUNISHMENTS_PATH, topics: [topics.ranking] },
    Route.useLoaderData() ?? [],
  );
  return (
    <Page>
      <div className="leaderboard-head">
        <div>
          <h1>{t.punishments.title}</h1>
          <p className="ppp-cta">{t.punishments.intro}</p>
        </div>
      </div>
      <section className="panel">
        {bans.length ? (
          <div className="chart-stats-scroll">
            <table className="song-diff-table">
              <TableHead
                names={[
                  t.song.player,
                  t.punishments.why,
                  t.punishments.from,
                  t.punishments.ends,
                  t.punishments.status,
                ]}
              />
              <tbody>
                {bans.map((ban) => (
                  <tr key={`${ban.player.id} ${ban.created}`}>
                    <td className={ban.state === "active" ? "punished" : undefined}>
                      <PlayerTag player={ban.player} />
                    </td>
                    <td>{ban.message || t.punishments.noReason}</td>
                    <td>{format.date(ban.created)}</td>
                    <td>{permanent(ban) ? t.punishments.permanent : format.date(ban.expires)}</td>
                    <td>
                      <span className={`status punishment-${ban.state}`}>
                        {t.punishments.state[ban.state]}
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

import { useDebouncedCallback } from "@tanstack/react-pacer/debouncer";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Arrow } from "../components/arrow";
import { Pager, Place, PlayerTag, Unlisted } from "../components/plays";
import { Avatar, Group, RoleTags, TableHead } from "../components/primitives";
import { useFormat, useT } from "../i18n";
import { getPlayerRanking, playerRankingPath } from "../leaderboard";
import { useLiveData } from "../live";
import { PLAYS_PAGE, tagNumber } from "../plays";
import { topics } from "../topics";

export const Route = createFileRoute("/leaderboard/")({
  loaderDeps: ({ search }) => ({
    page: search.page ?? 1,
    q: search.q ?? "",
    points: search.by === "points",
  }),
  loader: ({ deps }) => getPlayerRanking({ data: deps }),
  component: Players,
});

function Players() {
  const { page, q, points } = Route.useLoaderDeps();
  const ranking = useLiveData(
    { path: playerRankingPath(page, q, points), topics: [topics.ranking] },
    Route.useLoaderData(),
  );
  const navigate = useNavigate({ from: Route.fullPath });
  // each search loads a page of the ranking: only the last one typed is asked for
  const searchFor = useDebouncedCallback(
    (value: string) =>
      void navigate({
        search: (search) => ({ ...search, q: value || undefined, page: undefined }),
        replace: true,
      }),
    { wait: 250 },
  );
  const t = useT();
  const format = useFormat();
  const score = (player: { rks: number; points: number }) =>
    points ? format.number(Math.round(player.points)) : player.rks.toFixed(2);
  // the first three stand on a podium, on the ranking's first page only: a search or a later page is a plain list
  const podium = page === 1 && !q ? ranking.players.filter((player) => player.rank <= 3) : [];
  const rest = ranking.players.slice(podium.length);
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">{t.leaderboard.players}</h2>
        <Group label={t.leaderboard.players}>
          {[t.leaderboard.vanilla, "Phigros++"].map((label, option) => (
            <Link
              key={label}
              to="."
              search={(search) => ({
                ...search,
                by: option === 1 ? ("points" as const) : undefined,
                page: undefined,
              })}
              className="seg-option"
              activeOptions={{ exact: true }}
              aria-current={points === (option === 1) || undefined}
            >
              {label}
            </Link>
          ))}
        </Group>
        {/* uncontrolled, the search only changes once its page loaded and would undo what's being typed */}
        <input
          className="field search-field"
          type="search"
          placeholder={t.leaderboard.searchPlayers}
          aria-label={t.leaderboard.searchPlayers}
          defaultValue={q}
          onChange={(event) => searchFor(event.target.value)}
        />
      </div>
      {podium.length > 0 && (
        <ol className="podium">
          {podium.map(({ rank, player, unlisted, ...scores }) => (
            <li key={player.id} className={`place-${rank}`}>
              <Link to="/players/$id" params={{ id: player.id }} className="podium-card arrow-link">
                <span className="podium-place">
                  <b>{rank}</b>
                </span>
                <Avatar name={player.avatar} className="podium-avatar" />
                <span className="podium-name">
                  {player.name}
                  <span className="meta">#{tagNumber(player.number)}</span>
                </span>
                <RoleTags roles={player.roles} />
                {unlisted && <Unlisted />}
                <span className="podium-rks">{score(scores)}</span>
                <Arrow />
              </Link>
            </li>
          ))}
        </ol>
      )}
      {rest.length > 0 && (
        <div className="chart-stats-scroll">
          <table className="song-diff-table">
            <TableHead names={["#", t.song.player, points ? t.leaderboard.points : "RKS"]} />
            <tbody>
              {rest.map((player) => (
                <tr key={player.player.id}>
                  <Place rank={player.rank} />
                  <td>
                    <PlayerTag player={player.player}>{player.unlisted && <Unlisted />}</PlayerTag>
                  </td>
                  <td className="num">{score(player)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!ranking.count && (
        <p className="meta">{q ? t.leaderboard.noPlayers : t.leaderboard.noRanked}</p>
      )}
      <Pager page={page} pages={Math.ceil(ranking.count / PLAYS_PAGE)} />
    </section>
  );
}

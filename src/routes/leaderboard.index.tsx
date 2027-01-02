import { useDebouncedCallback } from "@tanstack/react-pacer/debouncer";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Cover, cx, Empty, Input, TableCell, TableRow } from "judgeline";
import {
  BoardTable,
  Pager,
  PLACE_COLORS,
  Place,
  PlayerTag,
  SearchTabs,
  Unlisted,
} from "../components/plays";
import { Avatar, RoleTags, Section } from "../components/primitives";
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

// the first stands in the middle, a step higher
const STEPS: Record<number, string> = { 1: "md:order-2", 2: "md:order-1", 3: "md:order-3" };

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
    <Section
      title={t.leaderboard.players}
      end={
        <>
          <SearchTabs
            label={t.leaderboard.players}
            tabs={[t.leaderboard.vanilla, "Phigros++"].map((name, option) => ({
              name,
              current: points === (option === 1),
              search: { by: option === 1 ? "points" : undefined, page: undefined },
            }))}
          />
          {/* uncontrolled, the search only changes once its page loaded and would undo what's being typed */}
          <Input
            className="sm:w-64 lg:max-xl:w-full"
            type="search"
            placeholder={t.leaderboard.searchPlayers}
            aria-label={t.leaderboard.searchPlayers}
            defaultValue={q}
            onChange={(event) => searchFor(event.target.value)}
          />
        </>
      }
    >
      {podium.length > 0 && (
        <ol className="mb-5 grid gap-2 px-3 md:grid-cols-[1fr_1.12fr_1fr] md:items-end md:gap-4 md:px-7">
          {podium.map(({ rank, player, unlisted, ...scores }) => (
            <li key={player.id} className={cx(STEPS[rank], PLACE_COLORS[rank])}>
              <Link
                to="/players/$id"
                params={{ id: player.id }}
                className="group plate plate-fill flex items-center gap-3 px-4 py-2.5 before:border-current before:border-t-3 hover:plate-line md:grid md:justify-items-center md:gap-1.5 md:px-5 md:pt-14 md:pb-5 md:text-center"
              >
                <b className="min-w-5 font-semibold text-3xl leading-none md:absolute md:start-10 md:top-4 md:text-4xl">
                  {rank}
                </b>
                <Cover
                  className={cx(
                    "h-11 w-14 md:mb-1.5",
                    rank === 1 ? "md:h-28 md:w-34" : "md:h-21 md:w-26",
                  )}
                >
                  <Avatar name={player.avatar} />
                </Cover>
                <span className="grid min-w-0 flex-1 justify-items-start gap-0.5 text-white md:w-full md:justify-items-center md:gap-1">
                  <span className="max-w-full truncate text-lg group-hover:text-glow md:text-xl">
                    {player.name}
                    <span className="text-dim max-xl:block max-xl:text-sm max-xl:leading-tight">
                      #{tagNumber(player.number)}
                    </span>
                  </span>
                  <RoleTags roles={player.roles} />
                  {unlisted && <Unlisted />}
                </span>
                <span className="text-2xl text-white leading-tight md:text-4xl">
                  {score(scores)}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      {rest.length > 0 && (
        <BoardTable
          names={["#", t.song.player, points ? t.leaderboard.points : "RKS"]}
          className="[&_th:first-child]:w-16 max-sm:[&_th:first-child]:w-12"
        >
          {rest.map((player) => (
            <TableRow key={player.player.id} className="animate-slide-in stagger">
              <Place rank={player.rank} />
              <TableCell>
                <PlayerTag player={player.player}>{player.unlisted && <Unlisted />}</PlayerTag>
              </TableCell>
              <TableCell className="text-lg">{score(player)}</TableCell>
            </TableRow>
          ))}
        </BoardTable>
      )}
      {!ranking.count && <Empty>{q ? t.leaderboard.noPlayers : t.leaderboard.noRanked}</Empty>}
      <Pager page={page} pages={Math.ceil(ranking.count / PLAYS_PAGE)} />
    </Section>
  );
}

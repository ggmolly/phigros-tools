import { createFileRoute, notFound } from "@tanstack/react-router";
import { ButtonLink } from "judgeline";
import * as v from "valibot";
import { Page } from "../components/chrome";
import { GameLink } from "../components/game-link";
import { RoomHead } from "../components/rooms";
import { Bracket, Decisions, Entrants } from "../components/tournament";
import { useT } from "../i18n";
import { useLiveData } from "../live";
import { tagOf } from "../plays";
import { headT, pageMeta } from "../seo";
import { topics } from "../topics";
import {
  championOf,
  getTournament,
  type TournamentView,
  tournamentLink,
  tournamentPath,
} from "../tournaments";

// `code` is what its host invites with: the page then joins it in the game
export const Route = createFileRoute("/tournaments/$id")({
  validateSearch: v.object({ code: v.optional(v.fallback(v.string(), "")) }),
  loader: async ({ params }) => {
    const page = await getTournament({ data: params.id });
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData: page, match }) => {
    const { locale, t } = headT(match);
    if (!page) return {};
    const champion = championOf(page);
    return {
      meta: pageMeta({
        title: page.name,
        description: [
          t.tournaments.hosted(tagOf(page.host)),
          champion
            ? t.rooms.duel.wins(tagOf(champion))
            : t.tournaments.states[page.paused ? "paused" : page.state],
          t.rooms.players(page.players.length, page.cap),
          t.tournaments.description,
        ].join(" · "),
        path: `/tournaments/${page.id}`,
        locale,
        noindex: true,
      }),
    };
  },
  component: TournamentPage,
});

function TournamentPage() {
  const loaded = Route.useLoaderData();
  const { code } = Route.useSearch();
  const { id } = loaded;
  const page = useLiveData(
    { path: tournamentPath(id), topics: [topics.tournament(id)] },
    loaded,
    (raw: TournamentView) => raw,
  );
  const t = useT();
  const joins = page.state === "open" && code;
  const drawn = page.matches.length > 0;
  const champion = championOf(page);
  return (
    <Page className="space-y-4">
      <RoomHead
        title={page.name}
        facts={[
          t.tournaments.states[page.state === "running" && page.paused ? "paused" : page.state],
          champion && t.rooms.duel.wins(champion.name),
          t.rooms.players(page.players.length, page.cap),
          t.tournaments.hosted(page.host.name),
        ]}
      >
        <GameLink as={ButtonLink} href={tournamentLink(id, joins || undefined)}>
          {joins ? t.rooms.join : t.modsPage.open}
        </GameLink>
      </RoomHead>
      {drawn && <Bracket {...page} />}
      {page.decisions.length > 0 && <Decisions {...page} />}
      {page.players.length > 0 && !page.started && <Entrants players={page.players} />}
    </Page>
  );
}

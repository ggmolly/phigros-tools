import { createFileRoute, notFound } from "@tanstack/react-router";
import * as v from "valibot";
import { Arrow, BackLink } from "../components/arrow";
import { Page } from "../components/chrome";
import { GameLink } from "../components/game-link";
import { Share } from "../components/primitives";
import { Bracket, Decisions, Entrants } from "../components/tournament";
import { useT } from "../i18n";
import { useLiveData } from "../live";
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
    return {
      meta: pageMeta({
        title: page.name,
        description: t.tournaments.description,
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
    <Page className="room-page">
      <div className="chart-player-bar">
        <BackLink to="/rooms">{t.tabs.rooms}</BackLink>
        <div className="chart-player-heading">
          <h1 className="panel-title">{page.name}</h1>
          <p className="meta mod-facts">
            <span>
              {
                t.tournaments.states[
                  page.state === "running" && page.paused ? "paused" : page.state
                ]
              }
            </span>
            {champion && <span>{t.rooms.duel.wins(champion.name)}</span>}
            <span>{t.rooms.players(page.players.length, page.cap)}</span>
            <span>{t.tournaments.hosted(page.host.name)}</span>
          </p>
        </div>
        <span className="room-actions">
          <GameLink className="btn" href={tournamentLink(id, joins || undefined)}>
            {joins ? t.rooms.join : t.modsPage.open} <Arrow />
          </GameLink>
          <Share />
        </span>
      </div>
      {drawn && <Bracket {...page} />}
      {page.decisions.length > 0 && <Decisions {...page} />}
      {page.players.length > 0 && !page.started && <Entrants players={page.players} />}
    </Page>
  );
}

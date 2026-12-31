import { Link } from "@tanstack/react-router";
import { useFormat, useT } from "../i18n";
import type { Messages } from "../i18n/messages";
import type { PlayerName } from "../plays";
import type { TournamentMatch, TournamentView } from "../tournaments";
import { percent } from "./duel";
import { PlayerTag } from "./plays";
import { DATE_TIME } from "./primitives";
import { Num, Table } from "./rooms";

const roundOf = (t: Messages["tournaments"], size: number) =>
  size === 2 ? t.final : size === 4 ? t.semifinals : size === 8 ? t.quarterfinals : t.round(size);

export function Entrants({ players }: Pick<TournamentView, "players">) {
  const t = useT();
  return (
    <section className="panel">
      <Table label={t.song.player}>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col" className="room-player">
              {t.song.player}
            </th>
            <th scope="col" className="end">
              RKS
            </th>
          </tr>
        </thead>
        <tbody>
          {players.map(({ player, seed, rks }) => (
            <tr key={player.id}>
              <td className="num">{seed ?? "-"}</td>
              <td className="room-player">
                <PlayerTag player={player} />
              </td>
              <Num>{rks.toFixed(2)}</Num>
            </tr>
          ))}
        </tbody>
      </Table>
    </section>
  );
}

function Match({ match, names }: { match: TournamentMatch; names: Map<string, PlayerName> }) {
  const t = useT();
  const { state, winner, why, room, result, third } = match;
  const live = state === "open" || state === "live";
  const note = live
    ? t.rooms.playing
    : why === "bye" || why === "absent"
      ? t.tournaments[why]
      : why && why !== "acc" && t.rooms.duel.why[why];
  const box = (
    <>
      {third && <span className="meta">{t.tournaments.third}</span>}
      {[match.a, match.b].map((id, index) => (
        <span key={id ?? index} className="bracket-player" data-won={id !== null && id === winner}>
          <span>{id ? names.get(id)!.name : "-"}</span>
          {id && result && <span className="num">{percent(result.totals[id] ?? 0)}</span>}
        </span>
      ))}
      {note && <span className={live ? "bracket-live" : "meta"}>{note}</span>}
    </>
  );
  // a match nobody played has no page
  return room && (live || result) ? (
    <Link to="/rooms/$id" params={{ id: room }} className="bracket-match">
      {box}
    </Link>
  ) : (
    <div className="bracket-match">{box}</div>
  );
}

export function Bracket({ size, players, matches }: TournamentView) {
  const t = useT();
  const names = new Map(players.map(({ player }) => [player.id, player]));
  const rounds = Array.from({ length: Math.log2(size) }, (_, at) => at + 1);
  return (
    <section className="panel">
      <h2 className="panel-title">{t.tournaments.bracket}</h2>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a region that scrolls must take focus to be scrolled by keys */}
      <section className="bracket" tabIndex={0} aria-label={t.tournaments.bracket}>
        {rounds.map((round) => (
          <div key={round} className="bracket-round">
            <h3 className="meta">{roundOf(t.tournaments, size / 2 ** (round - 1))}</h3>
            <ol>
              {matches
                .filter((match) => match.round === round)
                .map((match) => (
                  <li key={match.slot}>
                    <Match match={match} names={names} />
                  </li>
                ))}
            </ol>
          </div>
        ))}
      </section>
    </section>
  );
}

export function Decisions({ size, decisions }: TournamentView) {
  const t = useT();
  const format = useFormat();
  const { decided, decisions: title } = t.tournaments;
  return (
    <section className="panel">
      <h2 className="panel-title">{title}</h2>
      <ul className="bracket-decisions">
        {decisions.map(({ round, slot, by, at, what, player }) => (
          <li key={`${at} ${round} ${slot}`}>
            {decided[what](by.name, player?.name ?? "")}{" "}
            <span className="meta">
              {round > 0 && `${roundOf(t.tournaments, size / 2 ** (round - 1))} · `}
              <time dateTime={new Date(at).toISOString()}>{format.date(at, DATE_TIME)}</time>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

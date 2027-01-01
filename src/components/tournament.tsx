import { Link } from "@tanstack/react-router";
import { useFormat, useT } from "../i18n";
import type { Messages } from "../i18n/messages";
import type { PlayerName } from "../plays";
import { sizeOf, type TournamentMatch, type TournamentView, timeOf } from "../tournaments";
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

function Time({ at }: { at: number }) {
  const format = useFormat();
  return <time dateTime={new Date(at).toISOString()}>{format.date(at, DATE_TIME)}</time>;
}

type MatchProps = { match: TournamentMatch; names: Map<string, PlayerName>; at: number };
function Match({ match, names, at }: MatchProps) {
  const t = useT();
  const { state, winner, why, room, result } = match;
  const live = state === "open" || state === "live";
  const quiet = why === "bye" || why === "absent" || why === "acc";
  const note = live
    ? t.rooms.playing
    : state === "pending"
      ? at > 0 && <Time at={at} />
      : why && !quiet && t.rooms.duel.why[why];
  const aside = (id: string | null) => {
    if (why === "bye") return t.tournaments.bye;
    if (why === "absent") return id !== winner && t.tournaments.absent;
    return id && result && percent(result.totals[id] ?? 0);
  };
  const box = (
    <>
      {(why === "bye" ? [winner] : [match.a, match.b]).map((id, index) => (
        <span key={id ?? index} className="bracket-player" data-won={id !== null && id === winner}>
          <span>{id ? names.get(id)!.name : "-"}</span>
          <span className="num">{aside(id)}</span>
        </span>
      ))}
      {note && <span className={live ? "bracket-note bracket-live" : "bracket-note"}>{note}</span>}
    </>
  );
  // a match nobody played has no page
  return room && (live || result?.rounds.length) ? (
    <Link to="/rooms/$id" params={{ id: room }} className="bracket-match">
      {box}
    </Link>
  ) : (
    <div className="bracket-match">{box}</div>
  );
}

export function Bracket(tournament: TournamentView) {
  const { size, players, matches } = tournament;
  const t = useT();
  const names = new Map(players.map(({ player }) => [player.id, player]));
  const rounds = Array.from({ length: Math.log2(size) }, (_, at) => at + 1);
  const third = matches.find((match) => match.third);
  return (
    <section className="panel">
      <h2 className="panel-title">{t.tournaments.bracket}</h2>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a region that scrolls must take focus to be scrolled by keys */}
      <section className="bracket" tabIndex={0} aria-label={t.tournaments.bracket}>
        {rounds.map((round) => (
          <div key={round} className="bracket-round">
            <h3>{roundOf(t.tournaments, size / 2 ** (round - 1))}</h3>
            <ol>
              {matches
                .filter((match) => match.round === round && !match.third)
                .map((match) => (
                  <li key={match.slot}>
                    <Match match={match} names={names} at={timeOf(tournament, match)} />
                  </li>
                ))}
            </ol>
          </div>
        ))}
      </section>
      {third && (
        <div className="bracket-third">
          <h3>{t.tournaments.third}</h3>
          <Match match={third} names={names} at={timeOf(tournament, third)} />
        </div>
      )}
    </section>
  );
}

export function Decisions({ size, decisions }: TournamentView) {
  const t = useT();
  const { decided, decisions: title } = t.tournaments;
  return (
    <section className="panel">
      <h2 className="panel-title">{title}</h2>
      <ul className="bracket-decisions">
        {decisions.map(({ round, slot, by, at, what, player }) => (
          <li key={`${at} ${round} ${slot}`}>
            {decided[what](by.name, player?.name ?? "")}{" "}
            <span className="meta">
              {round > 0 && `${roundOf(t.tournaments, sizeOf({ size }, { round }))} · `}
              <Time at={at} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

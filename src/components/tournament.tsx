import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { catalogSong, constantOf } from "../catalog";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import type { Messages } from "../i18n/messages";
import type { PlayerName } from "../plays";
import type { DuelPlay } from "../rooms";
import {
  championOf,
  type MatchResult,
  sizeOf,
  type TournamentMatch,
  type TournamentView,
  timeOf,
} from "../tournaments";
import { Arrow } from "./arrow";
import { percent } from "./duel";
import { PlayerTag } from "./plays";
import { Avatar, DATE_TIME, DialogHead, Difficulty, score7 } from "./primitives";
import { Num, Table } from "./rooms";

/** a round's name, by how many players it has */
export function roundOf(
  { tournaments: t }: Messages,
  { size, third }: { size: number; third?: true },
) {
  if (third) return t.third;
  return size === 2
    ? t.final
    : size === 4
      ? t.semifinals
      : size === 8
        ? t.quarterfinals
        : t.round(size);
}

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

type Names = Map<string, PlayerName>;
type MatchProps = { match: TournamentMatch; names: Names; at: number; onOpen: () => void };
function Match({ match, names, at, onOpen }: MatchProps) {
  const t = useT();
  const { state, winner, why, room, result } = match;
  const live = state === "open" || state === "live";
  const quiet = why === "bye" || why === "absent" || why === "acc";
  const note = live
    ? t.rooms.playing
    : state === "pending"
      ? at > 0 && <Time at={at} />
      : why && !quiet && t.rooms.duel.why[why];
  const played = result?.rounds.length ? result : undefined;
  const aside = (id: string | null) => {
    if (why === "bye") return t.tournaments.bye;
    if (why === "absent") return id !== winner && t.tournaments.absent;
    return id && played && percent(played.totals[id] ?? 0);
  };
  const box = (
    <>
      {(why === "bye" ? [winner] : [match.a, match.b]).map((id, index) => {
        const player = id && names.get(id);
        return (
          <span
            key={id ?? index}
            className="bracket-player"
            data-won={id !== null && id === winner}
            data-lost={winner !== null && id !== winner}
          >
            {player && <Avatar name={player.avatar} className="bracket-avatar" />}
            <span className="bracket-name">{player ? player.name : "-"}</span>
            <span className={played ? "bracket-total num" : "meta"}>{aside(id)}</span>
          </span>
        );
      })}
      {played && (
        <span className="bracket-songs">
          {played.rounds.map(({ song, level }) => (
            <img
              key={`${song} ${level}`}
              src={gameFile(`/covers/${song}.thumb.avif`)}
              alt=""
              loading="lazy"
            />
          ))}
        </span>
      )}
      {note && (
        <span className={live ? "bracket-note bracket-live" : "bracket-note"}>
          <span>{note}</span>
        </span>
      )}
    </>
  );
  // a match being played is followed in its room
  if (room && live)
    return (
      <Link to="/rooms/$id" params={{ id: room }} className="bracket-match">
        {box}
      </Link>
    );
  return played ? (
    <button type="button" className="bracket-match" aria-haspopup="dialog" onClick={onOpen}>
      {box}
    </button>
  ) : (
    <div className="bracket-match">{box}</div>
  );
}

type Round = MatchResult["rounds"][number];

function Song({ song, level, tiebreak }: Round) {
  const t = useT();
  const known = catalogSong(song);
  const constant = known && constantOf(known, level);
  return (
    <th scope="row">
      <span className="versus-cover">
        <img src={gameFile(`/covers/${song}.avif`)} alt="" />
        <span className="versus-level">
          <span>
            <Difficulty level={level} /> {constant?.toFixed(1)}
          </span>
        </span>
      </span>
      <Link to="/charts/$id" params={{ id: song }} className="versus-song">
        {known?.title ?? song}
      </Link>
      {tiebreak && <span className="meta">{t.rooms.duel.tiebreak}</span>}
    </th>
  );
}

function Result({ play, best }: { play?: DuelPlay; best: boolean }) {
  const t = useT();
  return (
    <td data-best={best}>
      {!play ? (
        "-"
      ) : play.zero ? (
        <span className="meta">{t.rooms.duel.left}</span>
      ) : (
        <>
          <strong>{percent(play.accuracy)}</strong>
          <span className="meta">{score7(play.score)}</span>
        </>
      )}
    </td>
  );
}

// what both players of a match did on each of its songs, as the game shows it
function Versus({
  match,
  round,
  names,
  onClose,
}: {
  match: TournamentMatch & { result: MatchResult };
  round: string;
  names: Names;
  onClose: () => void;
}) {
  const t = useT();
  const heading = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current!.showModal(), []);
  const { winner, why, room, result } = match;
  const d = t.rooms.duel;
  const sides = [names.get(match.a!)!, names.get(match.b!)!];
  const cells = sides.map((player) => (
    <th key={player.id} scope="col" data-won={player.id === winner}>
      <PlayerTag player={player} />
      <span className="versus-total">{percent(result.totals[player.id] ?? 0)}</span>
    </th>
  ));
  return (
    <dialog
      ref={dialog}
      className="versus"
      closedby="any"
      aria-labelledby={heading}
      onClose={onClose}
    >
      <DialogHead
        id={heading}
        title={winner ? d.wins(names.get(winner)!.name) : d.name}
        close={t.ppp.close}
      />
      <p className="meta">
        {round}
        {why && why !== "bye" && why !== "absent" && `, ${d.why[why]}`}
      </p>
      <table>
        <thead>
          <tr>
            {cells[0]}
            <td />
            {cells[1]}
          </tr>
        </thead>
        <tbody>
          {result.rounds.map((each) => {
            const [a, b] = sides.map(({ id }) => each.plays[id]);
            const best = Math.max(a?.accuracy ?? 0, b?.accuracy ?? 0);
            return (
              <tr key={`${each.song} ${each.level}`}>
                <Result play={a} best={a?.accuracy === best} />
                <Song {...each} />
                <Result play={b} best={b?.accuracy === best} />
              </tr>
            );
          })}
        </tbody>
      </table>
      {room && (
        <div className="dialog-actions">
          <Link to="/rooms/$id" params={{ id: room }} className="btn">
            {t.tournaments.replays} <Arrow />
          </Link>
        </div>
      )}
    </dialog>
  );
}

const keyOf = ({ round, slot }: TournamentMatch) => `${round} ${slot}`;

export function Bracket(tournament: TournamentView) {
  const { size, players, matches } = tournament;
  const t = useT();
  const [opened, setOpened] = useState<string>();
  const names: Names = new Map(players.map(({ player }) => [player.id, player]));
  const rounds = Array.from({ length: Math.log2(size) }, (_, at) => at + 1);
  const third = matches.find((match) => match.third);
  const champion = championOf(tournament)?.id;
  // found again at each push: a match played again has no result any more
  const shown = matches.find((match) => keyOf(match) === opened);
  const draw = (match: TournamentMatch) => (
    <Match
      match={match}
      names={names}
      at={timeOf(tournament, match)}
      onOpen={() => setOpened(keyOf(match))}
    />
  );
  return (
    <section className="panel">
      <h2 className="panel-title">{t.tournaments.bracket}</h2>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a region that scrolls must take focus to be scrolled by keys */}
      <section className="bracket" tabIndex={0} aria-label={t.tournaments.bracket}>
        {rounds.map((round) => (
          <div key={round} className="bracket-round">
            <h3>{roundOf(t, { size: size / 2 ** (round - 1) })}</h3>
            <ol>
              {matches
                .filter((match) => match.round === round && !match.third)
                .map((match) => (
                  <li
                    key={match.slot}
                    data-champion={champion !== undefined && match.winner === champion}
                  >
                    {draw(match)}
                  </li>
                ))}
            </ol>
          </div>
        ))}
      </section>
      {third && (
        <div className="bracket-third">
          <h3>{t.tournaments.third}</h3>
          {draw(third)}
        </div>
      )}
      {shown?.result && (
        <Versus
          key={opened}
          match={{ ...shown, result: shown.result }}
          round={roundOf(t, { size: sizeOf(tournament, shown), third: shown.third })}
          names={names}
          onClose={() => setOpened(undefined)}
        />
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
              {round > 0 && `${roundOf(t, { size: sizeOf({ size }, { round }) })} · `}
              <Time at={at} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

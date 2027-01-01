import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { catalogSong, constantOf } from "../catalog";
import { gameFile } from "../game";
import { useT } from "../i18n";
import type { PlayerName } from "../plays";
import { type DuelPlay, type DuelView, type RoomPlayer, rangeText } from "../rooms";
import { PlayerTag } from "./plays";
import { Difficulty, score7 } from "./primitives";

// the seconds left of a phase, counted from when the room said so
function Left({ duel }: { duel: DuelView }) {
  const [shown, setShown] = useState(duel.left ?? 0);
  // on `duel`, not its `left`: a turn may have as long left as the one before
  useEffect(() => {
    const end = Date.now() + (duel.left ?? 0);
    const tick = () => setShown(Math.max(0, end - Date.now()));
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [duel]);
  if (duel.left === undefined) return null;
  const seconds = Math.ceil(shown / 1000);
  return (
    <span className="duel-left">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}

export const percent = (accuracy: number) => `${accuracy.toFixed(2)}%`;

// `note` goes under the song's title, `now` is the song being played or the next one
interface Round {
  song: string;
  level: string;
  plays: Record<string, DuelPlay>;
  note?: string | false;
  now?: boolean;
}

function Song({ song, level, note }: Round) {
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
      {note && <span className="meta">{note}</span>}
    </th>
  );
}

function Result({ play, best }: { play?: DuelPlay; best: number }) {
  const t = useT();
  return (
    <td data-best={best > 0 && play?.accuracy === best}>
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

/** what both players of a match did on each of its songs, as the game shows it */
export function Scores({
  sides,
  totals,
  rounds,
  winner,
}: {
  sides: PlayerName[];
  totals: Record<string, number>;
  rounds: Round[];
  winner?: string | null;
}) {
  const t = useT();
  const [a, b] = sides.map((player) => (
    <th key={player.id} scope="col" data-won={player.id === winner}>
      <PlayerTag player={player} />
      <span className="versus-total">{percent(totals[player.id] ?? 0)}</span>
    </th>
  ));
  return (
    <table className="versus" aria-label={t.rooms.duel.name}>
      <thead>
        <tr>
          {a}
          <td />
          {b}
        </tr>
      </thead>
      <tbody>
        {rounds.map((round) => {
          const [left, right] = sides.map(({ id }) => round.plays[id]);
          const best = Math.max(left?.accuracy ?? 0, right?.accuracy ?? 0);
          return (
            <tr key={`${round.song} ${round.level}`} data-now={round.now}>
              <Result play={left} best={best} />
              <Song {...round} />
              <Result play={right} best={best} />
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** `seats` have the scores of the song being played */
export function DuelBoard({ duel, seats }: { duel: DuelView; seats: RoomPlayer[] }) {
  const t = useT();
  const d = t.rooms.duel;
  const { phase, players, cards, rounds, winner, why } = duel;
  const nameOf = (id?: string) => players?.find((player) => player.id === id)?.name ?? "";
  const step = duel.steps[duel.turn];
  const first = phase === "choosing" && duel.turn === 0 && players?.[0].name;
  const playing = rounds[duel.round]?.tiebreak ? d.tiebreak : d.song(duel.round + 1, duel.songs);
  const status = {
    waiting: duel.told.length === 2 ? d.common(duel.common, duel.needs) : d.waiting,
    choosing: step && (step.kind === "ban" ? d.banning : d.picking)(nameOf(step.by)),
    ready: `${playing} · ${d.waiting}`,
    playing: `${playing} · ${t.rooms.playing}`,
    settling: d.settling(nameOf(duel.asked)),
  }[phase];
  // the songs picked become rows of scores once all are known, which leaves the banned ones as tiles
  const drawing = duel.turn < duel.steps.length;
  const tiles = drawing ? cards : cards.filter((card) => card.state === "ban");
  const live = Object.fromEntries(
    seats
      .filter((seat) => phase === "playing" && (seat.playing || seat.score > 0))
      .map(({ player, accuracy, score }) => [player.id, { accuracy, score }]),
  );
  const rows = rounds.map(({ entry, tiebreak, plays }, index) => {
    const { song, level, state, by } = cards.find((card) => card.entry === entry)!;
    const now = !winner && index === duel.round;
    const note =
      now && phase === "playing"
        ? t.rooms.playing
        : tiebreak
          ? d.tiebreak
          : state !== "open" && `${d[state]} ${nameOf(by)}`;
    return { song, level, now, note, plays: now ? { ...live, ...plays } : plays };
  });
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">{d.name}</h2>
        <span className="panel-count">
          {rangeText(duel.range)} · {d.songs(duel.songs)}
        </span>
      </div>
      {winner && (
        <p className="duel-winner">
          {winner === "draw" ? d.draw : d.wins(nameOf(winner))}{" "}
          {why && <span className="meta">{d.why[why]}</span>}
        </p>
      )}
      <p className="meta">
        {first && `${d.flip(first)} · `}
        {status} <Left duel={duel} />
      </p>
      {players && !drawing && (
        <Scores sides={players} totals={duel.totals} rounds={rows} winner={winner} />
      )}
      {tiles.length > 0 && (
        <ul className="duel-cards">
          {tiles.map((card) => (
            <li key={card.entry} className="duel-card" data-state={card.state}>
              <img src={gameFile(`/covers/${card.song}.thumb.avif`)} alt="" />
              <strong>{catalogSong(card.song)?.title ?? card.song}</strong>
              <span className="meta">
                <Difficulty level={card.level} /> {(card.constant / 10).toFixed(1)}
              </span>
              {card.state !== "open" && (
                <span className="duel-tag">
                  {d[card.state]} {nameOf(card.by)} {card.random && `(${d.random})`}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

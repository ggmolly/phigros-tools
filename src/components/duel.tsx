import { useEffect, useState } from "react";
import { catalogSong } from "../catalog";
import { gameFile } from "../game";
import { useT } from "../i18n";
import { type DuelCard, type DuelView, rangeText } from "../rooms";
import { Difficulty } from "./primitives";
import { Num, Table } from "./rooms";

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

const titleOf = ({ song }: DuelCard) => catalogSong(song)?.title ?? song;

export const percent = (accuracy: number) => `${accuracy.toFixed(2)}%`;

export function DuelBoard({ duel }: { duel: DuelView }) {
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
  return (
    <section className="panel duel">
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
      {cards.length > 0 && (
        <ul className="duel-cards">
          {cards.map((card) => (
            <li key={card.entry} className="duel-card" data-state={card.state}>
              <img src={gameFile(`/covers/${card.song}.thumb.avif`)} alt="" />
              <strong>{titleOf(card)}</strong>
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
      {players && rounds.length > 0 && (
        <Table label={d.name}>
          <thead>
            <tr>
              <th scope="col" className="room-player">
                {t.charts.song}
              </th>
              {players.map((player) => (
                <th key={player.id} scope="col" className="end">
                  {player.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rounds.map((round) => (
              <tr key={round.entry}>
                <td className="room-player">
                  {titleOf(cards.find((card) => card.entry === round.entry)!)}{" "}
                  {round.tiebreak && <span className="meta">{d.tiebreak}</span>}
                </td>
                {players.map(({ id }) => {
                  const play = round.plays[id];
                  return (
                    <Num key={id} title={play?.zero && d.left}>
                      {play ? percent(play.accuracy) : "-"}
                    </Num>
                  );
                })}
              </tr>
            ))}
            <tr>
              <td className="room-player">{t.rooms.total}</td>
              {players.map(({ id }) => (
                <Num key={id}>{percent(duel.totals[id] ?? 0)}</Num>
              ))}
            </tr>
          </tbody>
        </Table>
      )}
    </section>
  );
}

import { Link } from "@tanstack/react-router";
import { Cover, cx, Gallery } from "judgeline";
import { useEffect, useState } from "react";
import { catalogSong, constantOf } from "../catalog";
import { gameFile } from "../game";
import { useT } from "../i18n";
import type { PlayerName } from "../plays";
import { type DuelPlay, type DuelView, type RoomPlayer, rangeText } from "../rooms";
import { Avatar, Difficulty, RoleTags, Section, score7 } from "./primitives";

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
    <span className="text-white tabular-nums">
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

function Song({ song, level, note, now }: Round) {
  const known = catalogSong(song);
  const constant = known && constantOf(known, level);
  return (
    <th scope="row" className="py-2 font-normal">
      <span className="relative mx-3 block">
        <Cover className={cx("aspect-3/2 sm:aspect-3/1", now && "ring-2 ring-glow")}>
          <img src={gameFile(`/covers/${song}.avif`)} alt="" />
        </Cover>
        <span className="plate plate-glass absolute -start-2 bottom-0 flex items-center gap-2 pe-3 text-sm">
          <Difficulty level={level} /> {constant?.toFixed(1)}
        </span>
      </span>
      <Link
        to="/charts/$id"
        params={{ id: song }}
        className="wrap-anywhere mt-1 block underline-offset-3 hover:underline max-sm:text-sm"
      >
        {known?.title ?? song}
      </Link>
      {note && <span className={cx("text-sm", now ? "text-glow" : "text-dim")}>{note}</span>}
    </th>
  );
}

function Result({ play, best }: { play?: DuelPlay; best: number }) {
  const t = useT();
  return (
    <td className="py-2">
      {!play ? (
        "-"
      ) : play.zero ? (
        <span className="text-dim">{t.rooms.duel.left}</span>
      ) : (
        <>
          <span
            className={cx(
              "block text-xl leading-tight sm:text-3xl",
              best > 0 && play.accuracy === best && "text-phi",
            )}
          >
            {percent(play.accuracy)}
          </span>
          <span className="text-dim max-sm:text-sm">{score7(play.score)}</span>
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
  const [a, b] = sides.map((player) => {
    const won = player.id === winner;
    return (
      <th key={player.id} scope="col" className="w-[31%] pb-2 font-normal sm:w-[32%]">
        <span
          className={cx(
            "plate mx-2 grid grid-cols-1 justify-items-center px-2 py-2",
            won ? "plate-line" : "plate-fill",
          )}
        >
          <Link
            to="/players/$id"
            params={{ id: player.id }}
            className="flex max-w-full items-center gap-x-2.5 hover:text-glow max-sm:flex-col max-sm:text-sm"
          >
            <Avatar name={player.avatar} className="size-8" />
            <span className="max-w-full truncate">{player.name}</span>
            <span className="contents max-sm:hidden">
              <RoleTags roles={player.roles} />
            </span>
          </Link>
          <span className={cx("sm:text-xl", won && "text-phi")}>
            {percent(totals[player.id] ?? 0)}
          </span>
        </span>
      </th>
    );
  });
  return (
    <table
      className="mx-auto w-full max-w-4xl table-fixed text-center"
      aria-label={t.rooms.duel.tag}
    >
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
            <tr key={`${round.song} ${round.level}`}>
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
          : state !== "open" && !duel.random && `${d[state]} ${nameOf(by)}`;
    return { song, level, now, note, plays: now ? { ...live, ...plays } : plays };
  });
  return (
    <Section
      title={duel.random ? d.randomName : d.name}
      note={`${rangeText(duel.range)} · ${d.songs(duel.songs)}`}
    >
      {winner && (
        <p className="text-2xl">
          {winner === "draw" ? d.draw : d.wins(nameOf(winner))}{" "}
          {why && <span className="text-base text-dim">{d.why[why]}</span>}
        </p>
      )}
      <p className="mb-4 text-dim">
        {first && `${d.flip(first)} · `}
        {status} <Left duel={duel} />
      </p>
      {players && !drawing && (
        <Scores sides={players} totals={duel.totals} rounds={rows} winner={winner} />
      )}
      {tiles.length > 0 && (
        <Gallery className="mt-4 grid-cols-[repeat(auto-fill,minmax(min(11rem,40%),1fr))] gap-x-4 gap-y-3">
          {tiles.map((card) => (
            <li
              key={card.entry}
              className={cx(
                "grid min-w-0 content-start gap-1",
                card.state === "ban" && "opacity-45",
              )}
            >
              <img
                src={gameFile(`/covers/${card.song}.thumb.avif`)}
                alt=""
                className="aspect-video w-full object-cover"
              />
              <strong className="truncate font-medium">
                {catalogSong(card.song)?.title ?? card.song}
              </strong>
              <span className="text-dim">
                <Difficulty level={card.level} /> {(card.constant / 10).toFixed(1)}
              </span>
              {card.state !== "open" && (
                <span className={cx("text-sm", card.state === "decider" && "text-phi")}>
                  {d[card.state]} {nameOf(card.by)} {card.random && `(${d.random})`}
                </span>
              )}
            </li>
          ))}
        </Gallery>
      )}
    </Section>
  );
}

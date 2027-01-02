import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  cx,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogText,
  DialogTitle,
  TableCell,
  TableRow,
} from "judgeline";
import { useState } from "react";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import type { Messages } from "../i18n/messages";
import type { PlayerName } from "../plays";
import {
  championOf,
  type MatchResult,
  sizeOf,
  type TournamentMatch,
  type TournamentView,
  timeOf,
} from "../tournaments";
import { percent, Scores } from "./duel";
import { ToButton } from "./links";
import { Avatar, DATE_TIME, Scroll, Section } from "./primitives";
import { Headings, Num, Player, Table } from "./rooms";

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
    <Section>
      <Table label={t.song.player}>
        <Headings names={["#", t.song.player, "RKS"]} />
        <tbody>
          {players.map(({ player, seed, rks }) => (
            <TableRow key={player.id}>
              <TableCell className="px-4">{seed ?? "-"}</TableCell>
              <Player player={player} />
              <Num>{rks.toFixed(2)}</Num>
            </TableRow>
          ))}
        </tbody>
      </Table>
    </Section>
  );
}

function Time({ at }: { at: number }) {
  const format = useFormat();
  return <time dateTime={new Date(at).toISOString()}>{format.date(at, DATE_TIME)}</time>;
}

// slanted whole, its texts set upright again
const BOX = "slanted block w-full min-w-0 bg-panel text-start";
const OPENS = "group transition-shadow hover:shadow-glow active:bg-black";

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
        const won = id !== null && id === winner;
        const lost = winner !== null && id !== winner && "opacity-66";
        return (
          <span
            key={id ?? index}
            className={cx(
              "flex h-10.5 items-center gap-3 pe-4 not-first:border-black/60 not-first:border-t",
              won && "bg-line",
            )}
          >
            {player && (
              <span className={cx("h-full w-10.5 shrink-0 overflow-hidden", lost)}>
                <Avatar name={player.avatar} className="upright size-full scale-125" />
              </span>
            )}
            <span className={cx("upright flex-1 truncate text-lg first:ps-4", lost)}>
              {player ? player.name : "-"}
            </span>
            <span
              className={cx(
                "upright",
                played ? "text-lg" : "text-dim",
                played && won && "text-phi",
                lost,
              )}
            >
              {aside(id)}
            </span>
          </span>
        );
      })}
      {played && (
        <span className="flex h-6.5 gap-0.75 pt-0.75">
          {played.rounds.map(({ song, level }) => (
            <span key={`${song} ${level}`} className="min-w-0 flex-1 overflow-hidden">
              <img
                src={gameFile(`/covers/${song}.thumb.avif`)}
                alt=""
                loading="lazy"
                className="upright size-full scale-115 object-cover opacity-70 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
              />
            </span>
          ))}
        </span>
      )}
      {note && (
        <span className={cx("flex px-4 py-1 text-sm", live ? "text-glow" : "text-dim")}>
          <span className="upright">{note}</span>
        </span>
      )}
    </>
  );
  // a match being played is followed in its room
  if (room && live)
    return (
      <Link to="/rooms/$id" params={{ id: room }} className={`${BOX} ${OPENS}`}>
        {box}
      </Link>
    );
  return played ? (
    <button type="button" className={`${BOX} ${OPENS}`} aria-haspopup="dialog" onClick={onOpen}>
      {box}
    </button>
  ) : (
    <div className={BOX}>{box}</div>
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
  const { winner, why, room, result } = match;
  const d = t.rooms.duel;
  const sides = [names.get(match.a!)!, names.get(match.b!)!];
  return (
    <Dialog modal closedby="any" className="w-4xl px-4 py-6 sm:px-7" onClose={onClose}>
      <DialogHead>
        <DialogTitle>{winner ? d.wins(names.get(winner)!.name) : d.name}</DialogTitle>
        <DialogClose aria-label={t.ppp.close} />
      </DialogHead>
      <DialogText>
        {round}
        {why && why !== "bye" && why !== "absent" && `, ${d.why[why]}`}
      </DialogText>
      <Scores
        sides={sides}
        totals={result.totals}
        rounds={result.rounds.map((each) => ({ ...each, note: each.tiebreak && d.tiebreak }))}
        winner={winner}
      />
      {room && (
        <DialogActions>
          <ToButton to="/rooms/$id" params={{ id: room }}>
            {t.tournaments.replays} <ArrowRight className="size-5" />
          </ToButton>
        </DialogActions>
      )}
    </Dialog>
  );
}

// half of what links two matches to the one their winners play. rows as high as each other keep each match in the middle
// of the two it comes from
function Lines({ lit, from, to }: { lit: boolean; from: boolean; to: false | "up" | "down" }) {
  const line = cx("absolute w-6", lit ? "border-phi" : "border-white/30");
  return (
    <>
      {from && <span className={cx(line, "end-full top-[calc(50%-1px)] border-t-2")} />}
      {to && (
        <span
          className={cx(
            line,
            "start-full h-[calc(50%+1px)] border-e-2",
            to === "up" ? "bottom-[calc(50%-1px)] border-b-2" : "top-[calc(50%-1px)] border-t-2",
          )}
        />
      )}
    </>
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
    <Section title={t.tournaments.bracket}>
      <Scroll
        aria-label={t.tournaments.bracket}
        className="flex gap-12 overflow-x-auto px-5 pb-1.5"
      >
        {rounds.map((round) => (
          <div key={round} className="flex shrink-0 grow basis-64 flex-col">
            <h3 className="mb-1.5 text-dim">{roundOf(t, { size: size / 2 ** (round - 1) })}</h3>
            <ol className="grid flex-1 auto-rows-fr">
              {matches
                .filter((match) => match.round === round && !match.third)
                .map((match, index) => (
                  <li key={match.slot} className="relative flex items-center py-2.5">
                    <Lines
                      lit={champion !== undefined && match.winner === champion}
                      from={round > 1}
                      to={round < rounds.length && (index % 2 ? "up" : "down")}
                    />
                    {draw(match)}
                  </li>
                ))}
            </ol>
          </div>
        ))}
      </Scroll>
      {third && (
        <div className="mt-5 grid max-w-80 gap-2.5 px-5">
          <h3 className="text-dim">{t.tournaments.third}</h3>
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
    </Section>
  );
}

export function Decisions({ size, decisions }: TournamentView) {
  const t = useT();
  const { decided, decisions: title } = t.tournaments;
  return (
    <Section title={title}>
      <ul className="grid gap-2">
        {decisions.map(({ round, slot, by, at, what, player }) => (
          <li key={`${at} ${round} ${slot}`}>
            {decided[what](by.name, player?.name ?? "")}{" "}
            <span className="text-dim">
              {round > 0 &&
                `${roundOf(t, {
                  size: sizeOf({ size }, { round }),
                  third: (round === Math.log2(size) && slot === 1) || undefined,
                })} · `}
              <Time at={at} />
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

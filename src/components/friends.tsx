import { ArrowRight, Bar, Button, Empty, Input, Plate, Users } from "judgeline";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { catalogSong } from "../catalog";
import { totalOf } from "../coo";
import { CHALLENGES_PATH, type Challenge, FRIENDSHIPS_PATH, type Friendship } from "../friends";
import { useT } from "../i18n";
import { useLiveData } from "../live";
import { type PlayerName, tagOf } from "../plays";
import { useSave } from "../save-context";
import type { Credential } from "../store";
import { topics } from "../topics";
import { ToButton } from "./links";
import { Modifiers } from "./modifiers";
import { PlayerTag } from "./plays";
import { Loading, RemoveButton, Section } from "./primitives";

// the requests to answer first, then the friends who are online, the others, and the requests sent
const ORDER = { incoming: 0, friend: 1, outgoing: 3 };
const place = (f: Friendship) => ORDER[f.state] + (f.state === "friend" && !f.online ? 1 : 0);

// a profile's friends and challenges are on the server's pushes (topics.friends), the lists of the game's own
const useFriendLists = <T,>(credential: Credential | undefined, path: string) =>
  useLiveData<T | undefined>(
    credential?.signer ? { path, topics: [topics.friends(credential.playerId)] } : undefined,
    undefined,
  );

function useFriends(credential: Credential | undefined) {
  const { fail } = useSave();
  const friends = useFriendLists<Friendship[]>(credential, FRIENDSHIPS_PATH);
  const change = (act: "addFriend" | "removeFriend") => (player: string) => {
    if (credential?.signer)
      void import("../friends").then((api) => api[act](credential.signer!, player)).catch(fail);
  };
  return { friends, add: change("addFriend"), remove: change("removeFriend") };
}

type Friends = ReturnType<typeof useFriends>;

const songTitle = (id: string) => catalogSong(id.replace(/\.0$/, ""))?.title ?? id;

function Status({ friendship: { state, online, playing } }: { friendship: Friendship }) {
  const t = useT();
  if (state !== "friend") return state === "incoming" ? t.friends.incoming : t.friends.outgoing;
  if (!online) return t.friends.offline;
  const title = playing && (playing.title ?? songTitle(playing.id));
  return (
    <Plate className="plate-glow text-ink text-xs">
      {title ? t.friends.playing(`${title} ${playing.level}`) : t.friends.online}
    </Plate>
  );
}

// a player, what there's to say about them, and the buttons at the end of their row
function Row({
  player,
  says,
  children,
}: {
  player: PlayerName;
  says: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="animate-slide-in stagger">
      <Bar className="min-h-16 flex-wrap justify-end gap-y-2 px-6 py-2">
        <span className="grid min-w-0 flex-[1_1_16rem] justify-items-start gap-1">
          <PlayerTag player={player} />
          <span className="text-dim text-sm">{says}</span>
        </span>
        {children}
      </Bar>
    </li>
  );
}

function Actions({
  friendship,
  add,
  remove,
}: { friendship: Friendship } & Omit<Friends, "friends">) {
  const t = useT();
  const { player, state } = friendship;
  if (state === "incoming")
    return (
      <>
        <Button onClick={() => add(player.id)}>{t.friends.accept}</Button>
        <Button look="glass" onClick={() => remove(player.id)}>
          {t.friends.decline}
        </Button>
      </>
    );
  return state === "outgoing" ? (
    <Button look="glass" onClick={() => remove(player.id)}>
      {t.friends.takeBack}
    </Button>
  ) : (
    <RemoveButton
      onClick={() => confirm(t.friends.removeConfirm(player.name)) && remove(player.id)}
    >
      {t.friends.remove}
    </RemoveButton>
  );
}

export function FriendsPanel({ credential }: { credential: Credential }) {
  const { home } = useSave();
  const t = useT();
  const { friends, add, remove } = useFriends(credential);
  const listed = useFriendLists<Challenge[]>(credential, CHALLENGES_PATH);
  // nothing is pushed when a challenge expires, so it goes away at its own time
  const [now, setNow] = useState(Date.now);
  const challenges = useMemo(() => listed?.filter((c) => c.expires > now), [listed, now]);
  useEffect(() => {
    if (!challenges?.length) return;
    const next = Math.min(...challenges.map((c) => c.expires));
    const timer = setTimeout(() => setNow(Date.now()), next - now);
    return () => clearTimeout(timer);
  }, [challenges, now]);
  const [typed, setTyped] = useState("");
  const me = home?.profile.player;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4.5">
      <Section
        aria-label={t.tabs.friends}
        title={t.tabs.friends}
        end={
          <form
            className="flex flex-wrap items-center gap-3 pe-1 max-sm:w-full"
            onSubmit={(event) => {
              event.preventDefault();
              if (!typed.trim()) return;
              add(typed);
              setTyped("");
            }}
          >
            <Input
              className="w-64 max-sm:w-full"
              value={typed}
              onChange={(event) => setTyped(event.currentTarget.value)}
              placeholder="Name#0042"
              aria-label={t.friends.add}
              maxLength={64}
            />
            <Button type="submit" className="max-sm:ms-auto">
              {t.friends.add} <ArrowRight className="size-5" />
            </Button>
          </form>
        }
      >
        {me && <p className="text-dim">{t.friends.yours(tagOf(me))}</p>}
        {!friends && <Loading className="mt-3" />}
        {friends?.length === 0 && (
          <Empty>
            <Users />
            {t.friends.empty}
          </Empty>
        )}
        {!!friends?.length && (
          <ul className="mt-4 grid grid-cols-1 gap-2 px-2">
            {friends
              .toSorted((a, b) => place(a) - place(b))
              .map((friendship) => (
                <Row
                  key={friendship.player.id}
                  player={friendship.player}
                  says={<Status friendship={friendship} />}
                >
                  <Actions friendship={friendship} add={add} remove={remove} />
                </Row>
              ))}
          </ul>
        )}
      </Section>
      {!!challenges?.length && (
        <Section aria-label={t.friends.challengesTitle} title={t.friends.challengesTitle}>
          <ul className="grid grid-cols-1 gap-2 px-2">
            {challenges.map((challenge) => (
              <ChallengeRow
                key={`${challenge.replay} ${challenge.player.id}`}
                challenge={challenge}
              />
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function ChallengeRow({ challenge }: { challenge: Challenge }) {
  const t = useT();
  const { player, sent, song, level, mods, score, replay, file, title } = challenge;
  const chart = `${title ?? songTitle(song)} ${level}`;
  const total = totalOf(score, mods).toLocaleString();
  return (
    <Row
      player={player}
      says={
        <>
          {sent ? t.friends.challengedThem(total, chart) : t.friends.challengesYou(total, chart)}{" "}
          <Modifiers mods={mods} />
        </>
      }
    >
      {/* a fan chart's replay plays in the game only */}
      {!file && (
        <ToButton look="glass" to="/replays/$id" params={{ id: replay }}>
          {t.song.watch}
        </ToButton>
      )}
    </Row>
  );
}

export function FriendBar({ credential, player }: { credential: Credential; player: PlayerName }) {
  const t = useT();
  const { friends, add, remove } = useFriends(credential);
  if (!friends) return null;
  const friendship = friends.find((each) => each.player.id === player.id);
  return (
    <div className="mb-4.5 flex flex-wrap items-center justify-end gap-3">
      {friendship ? (
        <>
          <span className="text-dim">
            {friendship.state === "friend" ? t.friends.friend : <Status friendship={friendship} />}
          </span>
          <Actions friendship={friendship} add={add} remove={remove} />
        </>
      ) : (
        <Button onClick={() => add(player.id)}>
          {t.friends.addFriend} <ArrowRight className="size-5" />
        </Button>
      )}
    </div>
  );
}

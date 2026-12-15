import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { catalogSong } from "../catalog";
import { totalOf } from "../coo";
import { CHALLENGES_PATH, type Challenge, FRIENDSHIPS_PATH, type Friendship } from "../friends";
import { useT } from "../i18n";
import { useLiveData } from "../live";
import { type PlayerName, tagOf } from "../plays";
import { useSave } from "../save-context";
import type { Credential } from "../store";
import { topics } from "../topics";
import { Arrow } from "./arrow";
import { Modifiers } from "./modifiers";
import { PlayerTag } from "./plays";
import { Loading } from "./primitives";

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
  if (!playing) return <b className="status status-verified">{t.friends.online}</b>;
  const title = playing.title ?? songTitle(playing.id);
  return <b className="status status-verified">{t.friends.playing(`${title} ${playing.level}`)}</b>;
}

function Friend({ friendship }: { friendship: Friendship }) {
  return (
    <span className="device-text">
      <PlayerTag player={friendship.player} />
      <span className="meta">
        <Status friendship={friendship} />
      </span>
    </span>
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
        <button type="button" className="btn" onClick={() => add(player.id)}>
          {t.friends.accept}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => remove(player.id)}>
          {t.friends.decline}
        </button>
      </>
    );
  return state === "outgoing" ? (
    <button type="button" className="btn btn-ghost" onClick={() => remove(player.id)}>
      {t.friends.takeBack}
    </button>
  ) : (
    <button
      type="button"
      className="btn btn-ghost btn-danger"
      onClick={() => confirm(t.friends.removeConfirm(player.name)) && remove(player.id)}
    >
      {t.friends.remove}
    </button>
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
    <>
      <section className="panel" aria-labelledby="friends-heading">
        <div className="panel-head devices-head">
          <h2 id="friends-heading" className="panel-title">
            {t.tabs.friends}
          </h2>
          <form
            className="friend-add"
            onSubmit={(event) => {
              event.preventDefault();
              if (!typed.trim()) return;
              add(typed);
              setTyped("");
            }}
          >
            <input
              className="field"
              value={typed}
              onChange={(event) => setTyped(event.currentTarget.value)}
              placeholder="Name#0042"
              aria-label={t.friends.add}
              maxLength={64}
            />
            <button type="submit" className="btn">
              {t.friends.add} <Arrow />
            </button>
          </form>
        </div>
        {me && <p className="meta">{t.friends.yours(tagOf(me))}</p>}
        {!friends && <Loading />}
        {friends?.length === 0 && <p className="meta">{t.friends.empty}</p>}
        <ul className="device-list">
          {friends
            ?.toSorted((a, b) => place(a) - place(b))
            .map((friendship) => (
              <li key={friendship.player.id}>
                <Friend friendship={friendship} />
                <span className="friend-actions">
                  <Actions friendship={friendship} add={add} remove={remove} />
                </span>
              </li>
            ))}
        </ul>
      </section>
      {!!challenges?.length && (
        <section className="panel" aria-labelledby="challenges-heading">
          <div className="panel-head">
            <h2 id="challenges-heading" className="panel-title">
              {t.friends.challengesTitle}
            </h2>
          </div>
          <ul className="device-list">
            {challenges.map((challenge) => (
              <li key={`${challenge.replay} ${challenge.player.id}`}>
                <ChallengeRow challenge={challenge} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function ChallengeRow({ challenge }: { challenge: Challenge }) {
  const t = useT();
  const { player, sent, song, level, mods, score, replay, file, title } = challenge;
  const chart = `${title ?? songTitle(song)} ${level}`;
  const total = totalOf(score, mods).toLocaleString();
  return (
    <>
      <span className="device-text">
        <PlayerTag player={player} />
        <span className="meta">
          {sent ? t.friends.challengedThem(total, chart) : t.friends.challengesYou(total, chart)}{" "}
          <Modifiers mods={mods} />
        </span>
      </span>
      {/* a fan chart's replay plays in the game only */}
      {!file && (
        <span className="friend-actions">
          <Link to="/replays/$id" params={{ id: replay }} className="btn btn-ghost">
            {t.song.watch}
          </Link>
        </span>
      )}
    </>
  );
}

export function FriendBar({ credential, player }: { credential: Credential; player: PlayerName }) {
  const t = useT();
  const { friends, add, remove } = useFriends(credential);
  if (!friends) return null;
  const friendship = friends.find((each) => each.player.id === player.id);
  return (
    <div className="friend-bar">
      {friendship ? (
        <>
          <span className="meta">
            {friendship.state === "friend" ? t.friends.friend : <Status friendship={friendship} />}
          </span>
          <Actions friendship={friendship} add={add} remove={remove} />
        </>
      ) : (
        <button type="button" className="btn" onClick={() => add(player.id)}>
          {t.friends.addFriend} <Arrow />
        </button>
      )}
    </div>
  );
}

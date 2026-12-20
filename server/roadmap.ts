import { and, desc, eq, notInArray, sql } from "drizzle-orm";
import { getQuery, getRouterParam, type H3Event, HTTPError } from "nitro/h3";
import * as v from "valibot";
import type { Thread } from "../src/bot";
import { tagOf } from "../src/plays";
import {
  type Behind,
  BODY,
  type Idea,
  type IdeaRow,
  KINDS,
  type Kind,
  OPEN,
  type Open,
  STAGES,
  type Stage,
  TITLE,
} from "../src/roadmap";
import { topics } from "../src/topics";
import { signedJson, signedPlayer, signedRival } from "./auth";
import { cached, DAY, whenChanged } from "./cache";
import { db, lock, taking } from "./db";
import { or404 } from "./page";
import { keyOf, player, playerId } from "./players";
import { announce } from "./queue";
import * as t from "./schema";
import { limiter } from "./socket";
import { post, site } from "./tell";

// the roadmap: the threads of the Discord server's two forums as the bot tells them (bot/roadmap.ts), and what the
// site adds to them, upvotes. Discord says what a thread is and where it stands, the site only asks the bot

const votes = sql<number>`(select count(*) from idea_votes where idea = ${t.ideas.id})::int`;
const ROW = {
  id: t.ideas.id,
  kind: t.ideas.kind,
  title: t.ideas.title,
  path: t.ideas.path,
  votes,
};
interface Row extends Pick<IdeaRow, "id" | "kind" | "title" | "votes"> {
  path: [Stage, number][];
}

const rowOf = ({ path, ...idea }: Row): IdeaRow => ({ ...idea, stage: path.at(-1)![0] });

// most upvoted first, then newest
export const ideasOf = cached((kind: Kind) =>
  db
    .select(ROW)
    .from(t.ideas)
    .where(eq(t.ideas.kind, kind))
    .orderBy(desc(votes), desc(t.ideas.created))
    .then((rows) => rows.map(rowOf)),
);

export const open = async () =>
  Object.fromEntries(
    await Promise.all(
      KINDS.map(async (kind) => [
        kind,
        (await ideasOf(kind)).filter((idea) => OPEN.includes(idea.stage)).length,
      ]),
    ),
  ) as Open;

export const ideaOf = cached(async (id: string): Promise<Idea | undefined> => {
  const [found] = await db
    .select({ ...ROW, body: t.ideas.body })
    .from(t.ideas)
    .where(eq(t.ideas.id, id));
  return found && { ...rowOf(found), body: found.body, path: found.path };
});

// who wrote what stays between the admins and Discord
export async function behind(id: string): Promise<Behind> {
  const [[found], replies] = await Promise.all([
    db
      .select({ name: t.ideas.name, player: t.players.id, url: t.ideas.url })
      .from(t.ideas)
      .leftJoin(t.players, eq(t.players.key, t.ideas.player))
      .where(eq(t.ideas.id, id)),
    db.select().from(t.idea_replies).where(eq(t.idea_replies.idea, id)).orderBy(t.idea_replies.at),
  ]);
  const { name, player, url } = or404(found);
  return {
    by: { name, ...(player && { player }) },
    url,
    replies: replies.map(({ id, name, body, at, edited }) => ({
      id,
      by: { name },
      body,
      at,
      edited,
    })),
  };
}

whenChanged(topics.roadmap, () => {
  ideasOf.clear();
  ideaOf.clear();
});

export function list(event: H3Event) {
  const { kind } = getQuery(event);
  return ideasOf(KINDS.find((each) => each === kind) ?? "suggestions");
}

export const one = async (event: H3Event) => or404(await ideaOf(getRouterParam(event, "id")!));

// ---------- what the bot tells (ASKED in server/bot.ts) ----------

// who waits for the thread of what they posted here, by their id and its title
const opened = new Map<string, (id: string) => void>();
const WAIT = 10_000;

// a thread as it is now. its poster is only taken the first time, their name stays the one they posted under.
// the replies are the ones told: any other is erased
export async function synced({ id, kind, title, url, stage, starter, replies }: Thread) {
  const by = starter?.by;
  const key = by && "player" in by ? await keyOf(by.player) : undefined;
  const found = key && (await player(key));
  if (by && "player" in by && !found) throw HTTPError.status(400, "No such player");
  const poster = found ? { player: key, name: tagOf(found) } : by && "discord" in by && by;
  const now = Date.now();
  const answer = await db.transaction(async (tx) => {
    await lock(tx, `idea:${id}`);
    const [old] = await tx
      .select({ path: t.ideas.path, reply: t.ideas.reply })
      .from(t.ideas)
      .where(eq(t.ideas.id, id));
    // a thread first seen without its first message isn't an idea
    if (!old && !(starter && poster)) return { reply: null, moved: false };
    const moved = !!old && old.path.at(-1)![0] !== stage;
    if (old)
      await tx
        .update(t.ideas)
        .set({
          title,
          url,
          ...(starter && { body: starter.body }),
          ...(moved && { path: [...old.path, [stage, now]] }),
        })
        .where(eq(t.ideas.id, id));
    else if (starter && poster) {
      const { body, created } = starter;
      // one first seen past New went through it when it was posted
      const path: [Stage, number][] = [["new", created]];
      if (stage !== "new") path.push([stage, now]);
      await tx.insert(t.ideas).values({ id, kind, title, url, body, created, path, ...poster });
    }
    await tx.delete(t.idea_replies).where(
      and(
        eq(t.idea_replies.idea, id),
        notInArray(
          t.idea_replies.id,
          replies.map((reply) => reply.id),
        ),
      ),
    );
    if (replies.length)
      await tx
        .insert(t.idea_replies)
        .values(replies.map((reply) => ({ ...reply, idea: id })))
        .onConflictDoUpdate({
          target: t.idea_replies.id,
          set: taking(t.idea_replies, "body", "edited"),
        });
    return { reply: old?.reply ?? null, moved };
  });
  await announce(topics.roadmap);
  if (found) opened.get(`${found.id}\n${title}`)?.(id);
  return answer;
}

export async function replied({ id, reply }: { id: string; reply: string }) {
  await db.update(t.ideas).set({ reply }).where(eq(t.ideas.id, id));
  return null;
}

export const known = async () =>
  (await db.select({ id: t.ideas.id }).from(t.ideas)).map(({ id }) => id);

// its upvotes go with it
export async function gone({ id }: { id: string }) {
  await db.delete(t.ideas).where(eq(t.ideas.id, id));
  await announce(topics.roadmap);
  return null;
}

// ---------- what a signed-in player does ----------

export const votedBy = async (key: Uint8Array) =>
  (
    await db
      .select({ idea: t.idea_votes.idea })
      .from(t.idea_votes)
      .where(eq(t.idea_votes.player, key))
  ).map(({ idea }) => idea);

export async function voted(event: H3Event) {
  const { key } = await signedPlayer(event);
  return votedBy(key);
}

// `+<id>` upvotes a suggestion, `-<id>` takes the upvote back
export async function vote(event: H3Event) {
  const { key, body } = await signedRival(event);
  const text = new TextDecoder().decode(body);
  const idea = or404(await ideaOf(text.slice(1)));
  if (idea.kind !== "suggestions" || (text[0] !== "+" && text[0] !== "-"))
    throw HTTPError.status(400);
  if (text[0] === "+")
    await db
      .insert(t.idea_votes)
      .values({ idea: idea.id, player: key, at: Date.now() })
      .onConflictDoNothing();
  else
    await db
      .delete(t.idea_votes)
      .where(and(eq(t.idea_votes.idea, idea.id), eq(t.idea_votes.player, key)));
  await Promise.all([announce(topics.roadmap), announce(topics.votes(playerId(key)))]);
  return votedBy(key);
}

const text = (min: number, max: number) =>
  v.pipe(v.string(), v.trim(), v.minLength(min), v.maxLength(max));
const Posted = v.object({ kind: v.picklist(KINDS), title: text(4, TITLE), body: text(10, BODY) });
// each post opens a thread on Discord
const posting = limiter({ idea: 3 }, DAY);

// the bot opens the thread, then tells it like any other: the answer names it when that came in time
export async function posted(event: H3Event) {
  const { body, found } = await signedRival(event);
  const idea = signedJson(Posted, body);
  if (!site) throw HTTPError.status(503, "No Discord bot");
  if (posting(found.id, "idea")) throw HTTPError.status(429, "Too many posts today");
  const waiting = `${found.id}\n${idea.title}`;
  const id = new Promise<string | null>((resolve) => {
    opened.set(waiting, resolve);
    setTimeout(resolve, WAIT, null);
  });
  await post({ t: "idea", ...idea, player: found.id, name: tagOf(found) });
  return { id: await id.finally(() => opened.delete(waiting)) };
}

// ---------- what an admin does (DONE in server/admin.ts) ----------

const Moved = v.object({ id: v.string(), stage: v.string() });

// the bot sets the thread's tag, which comes back as the idea's stage
export async function move(text: string) {
  const { id, stage } = v.parse(Moved, JSON.parse(text));
  const idea = or404(await ideaOf(id));
  const to = or404(STAGES[idea.kind].find((each) => each === stage));
  await post({ t: "stage", id, stage: to });
}

const Erased = v.object({ id: v.string(), message: v.optional(v.string()) });

// the bot deletes the thread on Discord, or the reply under it, which then leaves the site as any deleted there
export async function erase(text: string) {
  const { id, message } = v.parse(Erased, JSON.parse(text));
  const { replies } = await behind(id);
  if (message) or404(replies.some((reply) => reply.id === message));
  await post({ t: "erase", id, message });
}

import { and, desc, eq, sql } from "drizzle-orm";
import { type H3Event, HTTPError } from "nitro/h3";
import * as v from "valibot";
import { gameSongId } from "../src/catalog";
import { topics } from "../src/topics";
import { signedJson, signedPlayer } from "./auth";
import { db } from "./db";
import { announce } from "./queue";
import * as t from "./schema";

// requests and changes: see the wiki's Favorites.md. a song the site doesn't know yet (a newer game)
// is kept all the same, the site just doesn't show it

const MAX = 1000; // more than the game has songs
const MAX_CHANGES = 200;
const SONG = /^\P{Cc}{1,128}$/u; // a custom chart's id has its title's spaces

export async function favourites(key: Uint8Array) {
  const rows = await db
    .select({ song: t.favourites.song })
    .from(t.favourites)
    .where(eq(t.favourites.player, key))
    .orderBy(desc(t.favourites.added));
  return rows.map((row) => row.song);
}

function parse(body: string) {
  const lines = body.split("\n").filter(Boolean);
  if (lines.length > MAX_CHANGES) throw HTTPError.status(400, "Too many changes");
  return lines.map((line) => {
    const song = gameSongId(line.slice(1));
    if ((line[0] !== "+" && line[0] !== "-") || !SONG.test(song))
      throw HTTPError.status(400, `Not a change: ${line.slice(0, 140)}`);
    return { star: line[0] === "+", song };
  });
}

export async function change(event: H3Event) {
  const { key, body, found } = await signedPlayer(event);
  const changes = parse(new TextDecoder().decode(body));
  const now = Date.now();
  await db.transaction(async (tx) => {
    for (const [i, { star, song }] of changes.entries()) {
      if (!star)
        await tx
          .delete(t.favourites)
          .where(and(eq(t.favourites.player, key), eq(t.favourites.song, song)));
      // a song starred again moves to the top, as the one starred last
      else
        await tx
          .insert(t.favourites)
          .values({ player: key, song, added: now + i })
          .onConflictDoUpdate({
            target: [t.favourites.player, t.favourites.song],
            set: { added: now + i },
          });
    }
    const [{ count }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(t.favourites)
      .where(eq(t.favourites.player, key));
    if (count > MAX) throw HTTPError.status(400, "Too many favorites");
  });
  // the player's page shows them too
  await Promise.all([announce(topics.favourites(found.id)), announce(topics.player(found.id))]);
  return favourites(key);
}

// { hidden } in: hidden favorites show neither on the player's page nor with the bot
export async function hide(event: H3Event) {
  const { key, body, found } = await signedPlayer(event);
  const { hidden } = signedJson(v.object({ hidden: v.boolean() }), body);
  await db.update(t.players).set({ hide_favourites: hidden }).where(eq(t.players.key, key));
  await announce(topics.player(found.id));
  return { hidden };
}

export async function list(event: H3Event) {
  const { key } = await signedPlayer(event);
  return favourites(key);
}

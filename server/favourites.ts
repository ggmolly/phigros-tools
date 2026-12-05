import { and, desc, eq, sql } from "drizzle-orm";
import { type H3Event, HTTPError } from "nitro/h3";
import { canonicalSongId } from "../src/catalog";
import { signedPlayer } from "./auth";
import { db } from "./db";
import * as t from "./schema";

/*
 * Favourites: the songs a player starred, one star per song whatever its level. They belong to the Phigros++ profile
 * and are changed the same way by its game (mods/favourites.lua) and by a browser signed in to it, through signed
 * requests (server/auth.ts):
 *
 * - `POST /api/favourites` (empty body) answers the songs, the last starred first, as a JSON list of ids.
 * - `PUT /api/favourites` takes changes, one per line: `+<song>` stars a song, `-<song>` takes its star away. They're
 *   applied in their order, as the game kept them while it couldn't reach the site, then the list is answered.
 *
 * Songs are named as the site names them (the game's id without its ".0", an old name of a renamed song becomes its
 * new one). A song the site doesn't know yet (a newer game) is kept all the same, the site just doesn't show it.
 */

const MAX = 1000; // more than the game has songs
const MAX_CHANGES = 200;
const SONG = /^\S{1,128}$/;

/** A player's favourite songs, the last starred first. */
export async function favourites(key: Uint8Array) {
  const rows = await db
    .select({ song: t.favourites.song })
    .from(t.favourites)
    .where(eq(t.favourites.player, key))
    .orderBy(desc(t.favourites.added));
  return rows.map((row) => row.song);
}

/** The changes of a `PUT`, in their order, a 400 when one isn't one. */
function parse(body: string) {
  const lines = body.split("\n").filter(Boolean);
  if (lines.length > MAX_CHANGES) throw HTTPError.status(400, "Too many changes");
  return lines.map((line) => {
    const song = line.slice(1).replace(/\.0$/, "");
    if ((line[0] !== "+" && line[0] !== "-") || !SONG.test(song))
      throw HTTPError.status(400, `Not a change: ${line.slice(0, 140)}`);
    return { star: line[0] === "+", song: canonicalSongId(song) };
  });
}

export async function change(event: H3Event) {
  const { key, body } = await signedPlayer(event);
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
    if (count > MAX) throw HTTPError.status(400, "Too many favourites");
  });
  return favourites(key);
}

export async function list(event: H3Event) {
  const { key } = await signedPlayer(event);
  return favourites(key);
}

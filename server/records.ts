import { and, eq, sql } from "drizzle-orm";
import { HTTPError } from "nitro/h3";
import { gameSongId, isLevel } from "../src/catalog";
import { db, excluded, lock, type Tx } from "./db";
import { chartKey, raiseBests, updateRks } from "./replays";
import * as t from "./schema";

// imported records come from the game, declared ones were typed on the site (server/schema.ts)
// MAX also keeps each insert under the 65535 values a statement takes
const MAX = 4000;
const { bests, declared, imported } = t;

interface Sent {
  song: string;
  level: string;
  score: number;
  accuracy: number;
  fc: boolean;
  typed: boolean;
}

// lines of `<game song id>\t<level>\t<score>\t<accuracy>\t<1 if fc>`, Legacy levels skipped
// two of the game's songs can be one of the site's: the higher record stays
function parse(text: string) {
  const lines = text.split("\n").filter((line) => isLevel(line.split("\t")[1] ?? ""));
  if (lines.length > MAX) throw HTTPError.status(413, "Too many records");
  const read = (line: string) => {
    const [song = "", level = "", score, accuracy, fc, typed] = line.split("\t");
    const record: Sent = {
      song: gameSongId(song),
      level,
      score: Number(score),
      accuracy: Number(accuracy),
      fc: fc === "1",
      typed: typed === "1",
    };
    if (
      !Number.isInteger(record.score) ||
      record.score < 0 ||
      record.score > 1_000_000 ||
      !(record.accuracy >= 0 && record.accuracy <= 100)
    )
      throw HTTPError.status(400, `Bad record: ${line}`);
    return record;
  };
  const records = new Map<string, ReturnType<typeof read>>();
  for (const record of lines.map(read)) {
    const chart = chartKey(record);
    if (record.score >= (records.get(chart)?.score ?? 0)) records.set(chart, record);
  }
  return { count: lines.length, records };
}

// only records above the player's best, a higher one declared before stays
async function declare(tx: Tx, key: Uint8Array, records: Sent[]) {
  if (!records.length) return;
  const mine = await tx
    .select()
    .from(bests)
    .where(and(eq(bests.key, key), eq(bests.scope, 0)));
  const reached = new Map(mine.map((best) => [chartKey(best), best.score]));
  const above = records
    .filter((record) => (reached.get(chartKey(record)) ?? -1) < record.score)
    .map(({ typed, ...record }) => ({ ...record, key }));
  if (!above.length) return;
  await tx
    .insert(declared)
    .values(above)
    .onConflictDoUpdate({
      target: [declared.key, declared.song, declared.level],
      set: {
        score: excluded(declared.score),
        accuracy: excluded(declared.accuracy),
        fc: excluded(declared.fc),
      },
      setWhere: sql`excluded.score > ${declared.score}`,
    });
}

export async function declaredLines(key: Uint8Array, among?: Map<string, Sent>) {
  const rows = await db.select().from(declared).where(eq(declared.key, key));
  return rows
    .filter((row) => !among || among.get(chartKey(row))?.score === row.score)
    .map((row) => `${chartKey(row)}\t${row.score}`)
    .join("\n");
}

// returns how many were read, the ones that became bests, and the bests that beat what was sent
// (from another device or install) for the game to take back
export async function importRecords(key: Uint8Array, text: string) {
  const { count, records } = parse(text);
  const sent = [...records.values()];
  const updated = Date.now();
  // they count on the leaderboard like replays, where nothing better from the player is there
  const { raised, moved } = await db.transaction(async (tx) => {
    await lock(tx, key);
    if (!sent.length) return { raised: [], moved: false };
    await tx
      .insert(imported)
      .values(sent.map(({ typed, ...record }) => ({ ...record, key, updated })))
      .onConflictDoUpdate({
        target: [imported.key, imported.song, imported.level],
        set: {
          score: excluded(imported.score),
          accuracy: excluded(imported.accuracy),
          fc: excluded(imported.fc),
          updated: excluded(imported.updated),
        },
      });
    await declare(
      tx,
      key,
      sent.filter((record) => record.typed),
    );
    const raised = await raiseBests(
      tx,
      key,
      sent.map(({ typed, ...record }) => ({ ...record, played: null, sha256: null })),
    );
    return { raised, moved: await updateRks(tx, key) };
  });
  const mine = await db
    .select()
    .from(bests)
    .where(and(eq(bests.key, key), eq(bests.scope, 0)))
    .orderBy(bests.song, bests.level);
  const better = mine
    .filter((best) => {
      const game = records.get(chartKey(best));
      return (
        !game || best.score > game.score || best.accuracy > game.accuracy || (best.fc && !game.fc)
      );
    })
    // the game reads fc as a number
    .map(({ song, level, score, accuracy, fc }) => ({
      song,
      level,
      score,
      accuracy,
      fc: Number(fc),
    }));
  return { count, raised, moved, better, typed: await declaredLines(key, records) };
}

// replaces the declared ones. each is kept where it's above the best, and counts once a play from the game
// reaches it (see raiseBests)
export async function declareRecords(key: Uint8Array, text: string) {
  const { count, records } = parse(text);
  await db.transaction(async (tx) => {
    await lock(tx, key);
    await tx.delete(declared).where(eq(declared.key, key));
    await declare(tx, key, [...records.values()]);
  });
  return count;
}

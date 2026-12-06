import { SQL } from "bun";
import { type SQL as Fragment, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sql";
import { migrate } from "drizzle-orm/bun-sql/migrator";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";

// PostgreSQL, through Bun's own client. the tables are in server/schema.ts
const url = process.env.DATABASE_URL ?? "postgres://phigros@localhost/phigros";
const client = new SQL(url);
export const db = drizzle({ client });
// /admin's counts over whole tables get their own connections, so the pages never wait for them
export const slow = drizzle({ client: new SQL({ url, max: 3 }) });

// every query of a transaction goes through this, never through `db`
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// a transaction that reads a player's rows to decide what it writes takes the player's key first
export async function lock(tx: Tx, name: string | Uint8Array) {
  const text = typeof name === "string" ? name : Buffer.from(name).toString("hex");
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${text}, 0))`);
}

const excluded = (column: AnyPgColumn) => sql.raw(`excluded."${column.name}"`);

// the `set` of an upsert that takes these columns from the row it was refused for
export const taking = <T extends PgTable, K extends string>(
  table: T & Record<K, AnyPgColumn>,
  ...names: K[]
) => Object.fromEntries(names.map((name) => [name, excluded(table[name])])) as Record<K, Fragment>;

// the server and the worker start together: one brings the tables up to date, the other waits for it. migrate
// takes no lock of its own
const boot = await client.reserve();
await boot`select pg_advisory_lock(1)`;
try {
  await migrate(db, { migrationsFolder: "./drizzle" });
} finally {
  await boot`select pg_advisory_unlock(1)`;
  boot.release();
}

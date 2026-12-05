import { lt, sql } from "drizzle-orm";
import { today } from "./cache";
import { db } from "./db";
import { event_days, events } from "./schema";

/** The days a page seen stays, like the logs. */
export const KEPT = 90;
const BATCH = 500;

// the pages seen wait here and go in together, so a visit costs no write of its own
let waiting: (typeof events.$inferInsert)[] = [];

/** A page was seen. */
export function addEvent(row: typeof events.$inferInsert) {
  waiting.push(row);
  if (waiting.length >= BATCH) void flushEvents();
}

/** Writes the pages seen that wait, which the server does before it stops. */
export async function flushEvents() {
  const batch = waiting;
  waiting = [];
  if (!batch.length) return;
  try {
    await db.insert(events).values(batch);
  } catch (error) {
    // they stay first in line for the next try, the oldest going past a day's worth
    waiting = [...batch, ...waiting].slice(-50_000);
    throw error;
  }
}

/** Keeps the totals of each day that's over, and forgets the pages seen more than 90 days ago. */
export async function expireEvents() {
  const now = sql`${today()}::date`;
  const human = sql`filter (where not ${events.is_bot})`;
  await db
    .insert(event_days)
    .select(
      db
        .select({
          day: events.day,
          views: sql<number>`(count(*) ${human})::int`.as("views"),
          visitors: sql<number>`(count(distinct ${events.visitor_hash}) ${human})::int`.as(
            "visitors",
          ),
          bot_views: sql<number>`(count(*) filter (where ${events.is_bot}))::int`.as("bot_views"),
        })
        .from(events)
        .where(lt(events.day, now))
        .groupBy(events.day),
    )
    .onConflictDoNothing();
  await db.delete(events).where(lt(events.day, sql`${now} - ${KEPT}::int`));
}

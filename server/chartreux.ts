import { createHash, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { assertBodySize, getQuery, getRouterParam, type H3Event, HTTPError } from "nitro/h3";
import * as v from "valibot";
import type { Row, Run } from "../src/chartreux";
import { topics } from "../src/topics";
import { db, taking } from "./db";
import { announce } from "./queue";
import { chartreux_rows as rows, chartreux_runs as runs } from "./schema";

// chartreux is the model that writes charts, its training script (live.py there) tells what it measures with a token
// only its machines know: HASH is the SHA-512 of SALT then that token
const SALT = "6471102f2b307d1da5c127cc98ce80ef";
const HASH = Buffer.from(
  "e150340b7bb72a3161e91007d246984ef250c208a2d3e3f0cea93d43729364933e89ffd97a4396dc9fe1029ad6a63996773d6f14037a0a9630333e305782c1d8",
  "hex",
);

const whole = v.pipe(v.number(), v.integer(), v.minValue(0));
const Told = v.object({
  name: v.pipe(v.string(), v.nonEmpty(), v.maxLength(64)),
  at: whole,
  steps: whole,
  size: v.nullable(v.pipe(v.string(), v.maxLength(16))),
  // lines of its log: a step, the hours it took to get there, then every number by "<part>/<what>"
  lines: v.pipe(v.array(v.objectWithRest({ step: whole }, v.number())), v.minLength(1)),
});

export async function tell(event: H3Event) {
  const token = event.req.headers.get("authorization")?.replace("Bearer ", "") ?? "";
  const hash = createHash("sha512").update(SALT + token);
  if (!timingSafeEqual(hash.digest(), HASH)) throw HTTPError.status(401);
  assertBodySize(event, 4 * 1024 * 1024);
  const told = v.safeParse(Told, await event.req.json().catch(() => null));
  if (!told.success) throw HTTPError.status(400);
  const { lines, ...run } = told.output;

  // a step has several lines, training's then validation's, and is measured again by a run that resumed
  const merged = new Map<string, typeof rows.$inferInsert>();
  for (const { step, ...numbers } of lines)
    for (const [name, value] of Object.entries(numbers)) {
      const [part, what = part] = name.split("/") as [string, string?];
      const row = merged.get(`${part}/${step}`) ?? { run: run.name, part, step, numbers: {} };
      row.numbers[what] = value;
      merged.set(`${part}/${step}`, row);
    }
  await db.transaction(async (tx) => {
    await tx
      .insert(runs)
      .values(run)
      .onConflictDoUpdate({ target: runs.name, set: taking(runs, "at", "steps", "size") });
    await tx
      .insert(rows)
      .values([...merged.values()])
      .onConflictDoUpdate({
        target: [rows.run, rows.part, rows.step],
        set: { numbers: sql`${rows.numbers} || excluded.numbers` },
      });
  });
  await announce(topics.chartreux);
  return new Response(null, { status: 204 });
}

const number = (name: string) => sql<number | null>`(${rows.numbers}->>${name})::float8`;

export const allRuns = (): Promise<Run[]> =>
  db
    .select({
      name: runs.name,
      at: runs.at,
      steps: runs.steps,
      size: runs.size,
      step: sql<number>`max(${rows.step})`,
      hours: sql<number | null>`max(${number("hours")})`,
      best: sql<number | null>`min(${number("val")})`,
    })
    .from(runs)
    .innerJoin(rows, eq(rows.run, runs.name))
    .where(inArray(rows.part, ["hours", "loss"]))
    .groupBy(runs.name)
    .orderBy(desc(runs.at));

// what a run measured of ?part=, from the step ?after= on
export async function rowsOf(event: H3Event): Promise<Row[]> {
  const { part, after } = getQuery(event);
  const found = await db
    .select({ step: rows.step, numbers: rows.numbers })
    .from(rows)
    .where(
      and(
        eq(rows.run, getRouterParam(event, "run")!),
        eq(rows.part, String(part)),
        gte(rows.step, Number(after) || 0),
      ),
    )
    .orderBy(asc(rows.step));
  return found.map(({ step, numbers }) => ({ step, ...numbers }));
}

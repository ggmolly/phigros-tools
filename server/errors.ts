import { HTTPError } from "nitro/h3";
import { COUNTS, issuesOf, type Line, NAMES, SOURCES, type Source } from "../src/errors";
import { db } from "./db";
import { postId } from "./discord";
import { error_marks } from "./schema";

// the logs as the server reads them back from VictoriaLogs, and the errors they tell as /admin lists them
const LIMIT = 5000;
export const KEPT = "365d"; // how long the lines are kept

// a LogsQL query: `query` answers with the lines (JSON, one per line), `hits` with how many there were over time
export function askLogs(kind: string, form: URLSearchParams, limit?: unknown) {
  const logs = process.env.LOGS_URL;
  if (!logs) throw HTTPError.status(404, "No logs kept");
  form.set("timeout", "10s");
  if (kind === "query") form.set("limit", String(Math.min(LIMIT, Number(limit) || LIMIT)));
  return fetch(`${logs}/select/logsql/${kind}`, { method: "POST", body: form });
}

export async function logLines(query: string, limit?: number): Promise<Line[]> {
  const answer = await askLogs("query", new URLSearchParams({ query }), limit);
  const text = await answer.text();
  if (!answer.ok) throw HTTPError.status(400, text.slice(0, 300));
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

// each with the id it's named by (postId of server/discord.ts)
export async function errors(range: string, source?: Source) {
  const [marks, found] = await Promise.all([
    db.select().from(error_marks),
    Promise.all(
      (source ? [source] : NAMES).map(async (from) => {
        const { picked, by, where } = SOURCES[from];
        const rows = await logLines(
          `_time:${range} ${picked} | stats by (${[...by, ...where].join(", ")}) ${COUNTS}`,
        );
        return rows.map((row) => ({ from, row }));
      }),
    ),
  ]);
  return issuesOf(found.flat(), marks).map((issue) => ({ ...issue, id: postId(issue.message) }));
}

export async function errorOf(source: Source, id: string) {
  const found = (await errors(KEPT, source)).find((issue) => issue.id === id);
  if (!found) throw HTTPError.status(404, "No such error");
  return found;
}

import { defineHandler, getQuery, getRouterParam, HTTPError } from "nitro/h3";
import { allowed } from "../../../../admin";
import { askLogs } from "../../../../errors";

const KINDS = ["query", "hits"];
const PASSED = ["query", "start", "end", "step", "field"];

// a LogsQL query of /admin, asked of VictoriaLogs here: nothing else reaches it
export default defineHandler(async (event) => {
  await allowed(event);
  const kind = getRouterParam(event, "kind")!;
  if (!KINDS.includes(kind)) throw HTTPError.status(404);
  const asked = getQuery(event);
  const form = new URLSearchParams();
  for (const name of PASSED) if (asked[name]) form.set(name, String(asked[name]));
  const answer = await askLogs(kind, form, asked.limit);
  return new Response(answer.body, {
    status: answer.status,
    headers: { "content-type": answer.headers.get("content-type") ?? "text/plain" },
  });
});

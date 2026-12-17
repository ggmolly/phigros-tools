import { existsSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import type { H3Event } from "nitro/h3";

// what a line may carry: see the README's logs part, a room's name is never logged either
// time, level, event, proc and build are reserved field names
const LOGS = process.env.LOGS_URL;
const BATCH = 500;
const KEPT = 10_000; // lines held while VictoriaLogs is down, the oldest are dropped past it
// worker.mjs when built, worker.ts from the sources, the bot alike
// vite runs the server in a thread of that name, hence `isMainThread`
const main = Bun.isMainThread && /^(worker|bot)\.(mjs|ts)$/.exec(basename(Bun.main));
export const proc = main ? main[1]! : "app";
export const build = existsSync("./build") ? readFileSync("./build", "utf8").trim() : "dev";

type Fields = Record<string, unknown>;
type Level = "info" | "warn" | "error";

declare module "h3" {
  interface H3EventContext {
    rid?: string;
    began?: number;
    player?: string;
    log?: Fields;
  }
}

const waiting: string[] = [];
let dropped = 0;
let sending: Promise<void> | undefined;
let sentHook: (() => void) | undefined;

// runs after a flush stored lines: server/queue.ts tells the Logs tab of /admin (it imports this file, not the reverse)
export const onSent = (hook: () => void) => {
  sentHook = hook;
};

// drizzle's error message quotes the query's values and h3 wraps it
// so the line keeps the database's own error and the query without its values
function told(error: unknown): Fields {
  if (!(error instanceof Error)) return { error: String(error).slice(0, 500) };
  const failed = [error, error.cause].find(
    (each): each is Error & { query: string } =>
      each instanceof Error && "query" in each && "params" in each,
  );
  if (failed)
    return {
      ...told(failed.cause),
      query: failed.query.slice(0, 2000),
      stack: failed.stack?.replace(failed.message, "").slice(0, 4000),
    };
  return { error: error.message.slice(0, 500), stack: error.stack?.slice(0, 4000) };
}

function write(level: Level, event: string, { error, ...fields }: Fields = {}) {
  const line = JSON.stringify({
    time: new Date().toISOString(),
    level,
    event,
    proc,
    build,
    ...fields,
    ...(error === undefined ? {} : told(error)),
  });
  process.stdout.write(`${line}\n`);
  if (!LOGS) return;
  if (waiting.length >= KEPT) {
    waiting.shift();
    dropped += 1;
  }
  waiting.push(line);
  if (waiting.length >= BATCH) void flush();
}

async function send() {
  let stored = false;
  while (waiting.length) {
    const batch = waiting.splice(0, BATCH);
    try {
      const sent = await fetch(
        `${LOGS}/insert/jsonline?_stream_fields=proc&_time_field=time&_msg_field=event`,
        {
          method: "POST",
          // any other type is answered 200 and thrown away
          headers: { "content-type": "application/stream+json" },
          body: batch.join("\n"),
          signal: AbortSignal.timeout(5000),
        },
      );
      if (!sent.ok) throw new Error(`HTTP ${sent.status}`);
    } catch {
      // retried first next time, a request never waits for its log line
      waiting.unshift(...batch);
      break;
    }
    stored = true;
    if (dropped) write("warn", "log.dropped", { count: dropped });
    dropped = 0;
  }
  if (stored) sentHook?.();
}

export function flush(): Promise<void> {
  sending ??= send().finally(() => {
    sending = undefined;
  });
  return sending;
}
if (LOGS) setInterval(flush, 1000).unref();

export const log = {
  info: (event: string, fields?: Fields) => write("info", event, fields),
  warn: (event: string, fields?: Fields) => write("warn", event, fields),
  error: (event: string, fields?: Fields) => write("error", event, fields),
};

// merged into the request's single line, written once it's answered (server/plugins/log.ts)
export function note(event: H3Event, fields: Fields) {
  event.context.log = { ...event.context.log, ...fields };
}

export const logged = () => ({ waiting: waiting.length, dropped });

// TanStack Start only prints the errors it catches while rendering, so console output becomes log lines
if (build !== "dev")
  for (const level of ["warn", "error"] as const)
    console[level] = (...said: unknown[]) => {
      const error = said.find((part) => part instanceof Error);
      // what was rendering when the browser left ends with the request's AbortError
      write(error?.name === "AbortError" ? "info" : level, "console", {
        message: said
          .filter((part) => !(part instanceof Error))
          .map((part) => (typeof part === "string" ? part : Bun.inspect(part)))
          .join(" ")
          .slice(0, 2000),
        error,
      });
    };

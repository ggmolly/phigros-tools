import { randomBytes } from "node:crypto";
import { definePlugin } from "nitro";
import { getCookie, type H3Event } from "nitro/h3";
import { splitLocale } from "../../src/i18n/locales";
import { topics } from "../../src/topics";
import { HOUR } from "../cache";
import { clientOf, countryOf } from "../client";
import { keptDesks } from "../editor";
import { flushEvents } from "../events";
import { keptFriends } from "../friends";
import { handOver } from "../handover";
import { flush, log } from "../log";
import { announce } from "../queue";
import { keptRooms } from "../rooms";
import { SESSION, sessionClaim } from "../session";
import { gauges, kept } from "../stats";
import { idle } from "../tournaments"; // opens the matches a crash lost as the server starts

// a line per request, never with what was sent. files, beacons and what a page asks while it renders
// are left out unless they fail

// a page's path with what names a player, a chart or a room taken out: /players/*, /charts/*/play/*
const pageOf = (pathname: string) =>
  splitLocale(pathname)
    .path.split("/")
    .map((part, at) => (at < 2 || part === "play" || part === "plays" ? part : "*"))
    .join("/");

const QUIET = /^\/api\/(beacon|errors)$/;

export default definePlugin((nitro) => {
  // h3 prints what a handler threw, values of a failed query included: the error hook below says it instead
  if (nitro.h3) nitro.h3.config.silent = true;

  nitro.hooks.hook("request", (event) => {
    const { context } = event as H3Event;
    context.rid = randomBytes(8).toString("hex");
    context.began = performance.now();
  });

  nitro.hooks.hook("response", (response, raw) => {
    const event = raw as H3Event;
    const { req, context } = event;
    const { status } = response;
    const { pathname } = new URL(req.url);
    const matched = context.matchedRoute?.route;
    const page = !matched || matched === "/**";
    const socket = req.headers.get("upgrade") === "websocket";
    const html = (response.headers.get("content-type") ?? "").startsWith("text/html");
    // a page's own requests to the server come without the runtime a real one has
    const inner = !req.runtime;
    const quiet =
      inner ||
      QUIET.test(pathname) ||
      (page && !html && !pathname.startsWith("/_serverFn/")) ||
      (page && status >= 300 && status < 400);
    if (quiet && status < (QUIET.test(pathname) ? 400 : 500)) return;
    // a page the browser left while it rendered fails with the request's abort, which is no error of ours
    const aborted = req.signal.aborted;
    const failed = status >= 500 && !aborted && !(socket && status === 426);
    log[failed ? "error" : "info"]("http", {
      rid: context.rid,
      method: req.method,
      route: page ? pageOf(pathname) : matched,
      status,
      ms: Math.round(performance.now() - context.began!),
      bytes: Number(response.headers.get("content-length")) || undefined,
      player: context.player ?? sessionClaim(getCookie(event, SESSION))?.id,
      country: countryOf(req) ?? undefined,
      client: clientOf(req),
      ws: socket || undefined,
      inner: inner || undefined,
      aborted: aborted || undefined,
      ...context.log,
    });
  });

  // what a handler threw without meaning to. a refusal (4xx) only adds its code to the request's line
  nitro.hooks.hook("error", (error, { event, tags }) => {
    const status = (error as { status?: number }).status ?? 500;
    const context = (event as H3Event | undefined)?.context;
    if (status >= 500) return log.error("error", { rid: context?.rid, tags, error });
    const code = (error as { body?: { code?: unknown } }).body?.code;
    if (context && typeof code === "string") context.log = { ...context.log, code };
  });

  // before the lines are flushed, so the handover's own line goes too. then the process ends: its timers would
  // otherwise keep it until Docker kills it, and the next server waits for that
  nitro.hooks.hook("close", async () => {
    await idle();
    await Promise.all([
      handOver("rooms", keptRooms()),
      handOver("friends", keptFriends()),
      handOver("editor", keptDesks()),
    ]);
    await Promise.all([flushEvents(), flush()]);
    process.exit();
  });
  setInterval(() => flushEvents().catch((error) => log.error("events.failed", { error })), 5000);
  // what the server holds is only known now: these lines are what /admin draws of before (its Live tab)
  setInterval(() => {
    log.info("gauges", gauges());
    // the tabs read the line back once it's stored
    void flush().then(() => announce(topics.adminGauges));
  }, 60_000);
  const keep = () =>
    kept().then(
      (bytes) => log.info("kept", bytes),
      (error) => log.error("kept.failed", { error }),
    );
  void keep();
  setInterval(keep, HOUR);
  log.info("start");
});

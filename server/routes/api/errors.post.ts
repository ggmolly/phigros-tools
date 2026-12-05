import { assertBodySize, defineHandler, getCookie } from "nitro/h3";
import { UAParser } from "ua-parser-js";
import * as v from "valibot";
import { catalogSong } from "../../../src/catalog";
import { today } from "../../cache";
import { clientOf, countryOf, visitorOf } from "../../client";
import { announceError } from "../../discord";
import { build, log } from "../../log";
import { SESSION, sessionClaim } from "../../session";

const cut = (length: number) =>
  v.pipe(
    v.string(),
    v.transform((text) => text.slice(0, length)),
  );
const Report = v.object({
  kind: v.picklist(["error", "promise", "render", "lua"]),
  message: cut(300),
  stack: cut(4000),
  path: cut(512),
  // a lua error's (mod/phigrospp/lua/prelude.lua): what ran it ("1.0.3", "android:4.1.0.1", "Android 16"...),
  // the mods installed from GitHub, and in a song its id ("private" for a private chapter's), difficulty and modifiers
  phigrospp: v.optional(cut(32)),
  app: v.optional(cut(32)),
  native: v.optional(v.number()),
  game: v.optional(cut(32)),
  os: v.optional(cut(64)),
  language: v.optional(cut(32)),
  screen: v.optional(cut(16)),
  installed: v.optional(cut(512)),
  song: v.optional(cut(128)),
  difficulty: v.optional(cut(8)),
  replay: v.optional(v.boolean()),
  modifiers: v.optional(v.number()),
});

const EACH = 10; // reports a minute from one visitor
const ALL = 300; // and from everyone
let counts = new Map<string, number>();
setInterval(() => {
  counts = new Map();
}, 60_000).unref();
const over = (who: string, most: number) => {
  counts.set(who, (counts.get(who) ?? 0) + 1);
  return counts.get(who)! > most;
};

// an error a page (src/report.ts) or the game's own lua (phigrospp.fault, mod/phigrospp/lua/prelude.lua) ran into,
// for the log: what broke, where (a page, a scene) and in which build. one looping is heard a few times a minute
export default defineHandler(async (event) => {
  assertBodySize(event, 8192);
  const report = v.safeParse(Report, await event.req.json().catch(() => null));
  if (!report.success) return new Response(null, { status: 400 });
  const day = today();
  if (clientOf(event.req) === "bot" || over(visitorOf(event.req, day), EACH) || over("", ALL))
    return new Response(null, { status: 204 });
  const told = report.output;
  const game = told.kind === "lua";
  const { browser, device } = UAParser(event.req.headers.get("user-agent") ?? "");
  const seen = {
    ...(!game && { browser: browser.name, device: device.type ?? "desktop" }),
    country: countryOf(event.req) ?? undefined,
    player: sessionClaim(getCookie(event, SESSION))?.id,
  };
  log.warn(game ? "game.error" : "client.error", { ...told, ...seen });
  // what's left once the report's own fields are out is where it happened (path, and what ran the game)
  const { kind, message, stack, native, modifiers, song, difficulty, replay, ...place } = told;
  const played = [
    song && (catalogSong(song)?.title ?? song),
    difficulty && `[${difficulty}]`,
    replay && "(replay)",
  ];
  void announceError(
    {
      source: game ? "game" : "page",
      kind,
      message,
      stack,
      place: {
        ...place,
        ...seen,
        ...(game ? { song: song && played.filter(Boolean).join(" ") } : { build }),
      },
    },
    (game ? told.phigrospp : build) ?? "",
  ).catch((error) => log.error("error.post.failed", { error }));
  return new Response(null, { status: 204 });
});

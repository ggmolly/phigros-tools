import type { Client, MessageCreateOptions, SendableChannels } from "discord.js";
import type { ErrorPlace, Post } from "../src/bot";
import { LEVEL_COLORS } from "../src/modules";
import { releaseTag } from "../src/release";
import { SITE } from "../src/site";
import { config } from "./config";
import { file } from "./site";

// what the worker has the bot post (server/discord.ts)
const GLOW = 0x8fdcff;
const GOLD = 0xf5c94a; // a release of Phigros++, as its tag on the site

// how players get a release, said under its note
const IN_GAME = {
  name: "Updates in the game",
  value:
    "Open Phigros++ and tap the toast on the chapter screen, or Update in the Phigros++ settings.",
};
const INSTALLER = {
  name: "Needs the installer",
  value: `On Android, open the Phigros++ Installer and tap Update. On iPhone and iPad, patch the game again on [phigros.tools](${SITE}/phigrospp?device=ios).`,
};

/** A verified replay that took a better place in a chart's top 10, with the chart's podium card. */
async function rank(play: Extract<Post, { t: "rank" }>): Promise<MessageCreateOptions> {
  const id = encodeURIComponent(play.song);
  return {
    embeds: [
      {
        title: `${play.player} took #${play.rank} on ${play.title} [${play.level} ${play.constant.toFixed(1)}]`,
        url: `${SITE}/charts/${id}/plays/${play.level}`,
        description: `${play.was ? `Up from #${play.was} with` : "With"} ${play.score.toLocaleString("en-US")} (${play.accuracy.toFixed(2)}%), [watch the replay](${SITE}/replays/${play.sha256})`,
        color: Number.parseInt(LEVEL_COLORS[play.level]!.slice(1), 16),
        image: { url: "attachment://podium.jpg" },
        footer: { text: "Verified replay" },
        timestamp: new Date(play.date).toISOString(),
      },
    ],
    files: [await file(`/og/plays/${id}/${play.level}.jpg`, "podium.jpg")],
  };
}

/**
 * A note as one message that tells everyone: its title, how it starts, its sections and how the release reaches
 * players, over its first images. Embeds of the same url are shown as one, their images side by side.
 */
async function release(note: Extract<Post, { t: "release" }>): Promise<MessageCreateOptions> {
  const url = `${SITE}/releases/${note.slug}`;
  const [first, ...others] = note.posters.map((poster) => ({
    url,
    image: { url: `attachment://${poster}` },
  }));
  return {
    content: note.phigrospp
      ? `@everyone — version ${note.phigrospp} released!`
      : "@everyone — phigros.tools was updated!",
    allowedMentions: { parse: ["everyone"] },
    embeds: [
      {
        ...first,
        url,
        title: note.title,
        description: [note.summary, note.sections.map((section) => `- ${section}`).join("\n")]
          .filter(Boolean)
          .join("\n\n"),
        color: note.phigrospp ? GOLD : GLOW,
        author: { name: releaseTag(note) },
        fields: note.phigrospp ? [note.installer ? INSTALLER : IN_GAME] : [],
      },
      ...others,
    ],
    files: await Promise.all(note.posters.map((poster) => file(`/releases/${poster}`, poster))),
  };
}

const NEW = 0xff5c5c;
const BACK = 0xffa24a;
const KINDS: Record<string, string> = {
  error: "Uncaught error",
  promise: "Unhandled rejection",
  render: "Render error",
  lua: "Lua error",
};
// where an error happened, in the order shown: those too long to share a row come last
const PLACES: [keyof ErrorPlace, string][] = [
  ["phigrospp", "Phigros++"],
  ["app", "App"],
  ["game", "Game"],
  ["os", "System"],
  ["build", "Build"],
  ["browser", "Browser"],
  ["device", "Device"],
  ["language", "Language"],
  ["screen", "Screen"],
  ["country", "Country"],
  ["player", "Player"],
  ["song", "Song"],
  ["installed", "Mods installed"],
];
const WIDE = new Set(["song", "installed"]);
const STACK = 1500; // what's shown of a stack, its first lines being where it broke
const FENCE = "```";

// a country's code as its flag: each letter has a regional indicator symbol of its own
const flag = (country: string) =>
  String.fromCodePoint(...[...country].map((letter) => 0x1f1a5 + letter.charCodeAt(0)));
const shown = (field: keyof ErrorPlace, value: string) =>
  field === "player"
    ? `[${value}](${SITE}/players/${value})`
    : field === "country"
      ? `${flag(value)} ${value}`
      : field === "installed"
        ? value.replaceAll(" ", "\n")
        : value;

/** An error /admin hasn't seen before, or back after a fix, with where it happened and the start of its stack. */
function error(told: Extract<Post, { t: "error" }>): MessageCreateOptions {
  const { path, ...place } = told.place;
  const where = told.source === "page" ? `[${path}](${SITE}${path})` : path;
  // a stack's first line only says again what broke: lua's is "stack traceback:", a browser's the message
  const [first = "", ...rest] = told.stack.split("\n");
  const lines =
    first.includes(told.message) || first === "stack traceback:" ? rest : [first, ...rest];
  const stack = lines.join("\n").replaceAll("\t", "  ").slice(0, STACK).replaceAll(FENCE, "'''");
  return {
    embeds: [
      {
        author: {
          name: `${told.source === "game" ? "Game" : "Page"} error${told.fixed ? `, back after the fix in ${told.fixed}` : ""}`,
        },
        title: told.message.split("\n")[0]!.slice(0, 256),
        url: `${SITE}/admin?tab=errors&source=${told.source}`,
        description: [path && `On ${where}`, stack && `${FENCE}\n${stack}\n${FENCE}`]
          .filter(Boolean)
          .join("\n"),
        color: told.fixed ? BACK : NEW,
        fields: PLACES.filter(([field]) => place[field]).map(([field, name]) => ({
          name,
          value: shown(field, place[field]!).slice(0, 1024),
          inline: !WIDE.has(field),
        })),
        footer: { text: KINDS[told.kind] ?? told.kind },
        timestamp: new Date(told.date).toISOString(),
      },
    ],
  };
}

const CHANNELS = {
  rank: config.RANKS_CHANNEL,
  release: config.RELEASES_CHANNEL,
  error: config.ERRORS_CHANNEL,
};

/** Posts it in its channel. */
export async function send(client: Client, post: Post) {
  const message =
    post.t === "rank" ? await rank(post) : post.t === "release" ? await release(post) : error(post);
  await ((await client.channels.fetch(CHANNELS[post.t])) as SendableChannels).send(message);
}

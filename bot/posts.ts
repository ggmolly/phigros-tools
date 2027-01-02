import {
  type ButtonInteraction,
  ButtonStyle,
  type Client,
  ComponentType,
  escapeMarkdown,
  type MessageCreateOptions,
  type SendableChannels,
} from "discord.js";
import type { ErrorPlace, Post } from "../src/bot";
import { releaseTag } from "../src/release";
import { SITE } from "../src/site";
import { config } from "./config";
import { ask, file, levelColour } from "./site";

// what the worker has the bot post (server/discord.ts)
const GLOW = 0x8fdcff;
const GOLD = 0xf5c94a; // a release of Phigros++, as its tag on the site

// how players get a release, said under its note
const IN_GAME = {
  name: "Updates in the game",
  value:
    "Open Phigros++ and tap the toast on the chapter screen, or Update in the Phigros++ settings.",
};
const BETA = {
  name: "Get it in the game",
  value:
    "Set Updates channel to Beta in the Phigros++ settings, then tap Update there. If it needs the installer, the button opens it.",
};
const INSTALLER = {
  name: "Needs the installer",
  value: `On Android, open the Phigros++ Installer and tap Update. On iPhone and iPad, patch the game again on [phigros.tools](${SITE}/phigrospp?device=ios).`,
};

async function rank(play: Extract<Post, { t: "rank" }>): Promise<MessageCreateOptions> {
  const id = encodeURIComponent(play.song);
  return {
    embeds: [
      {
        title: `${play.player} took #${play.rank} on ${play.title} [${play.level} ${play.constant.toFixed(1)}]`,
        url: `${SITE}/charts/${id}/plays/${play.level}`,
        description: `${play.was ? `Up from #${play.was} with` : "With"} ${play.score.toLocaleString("en-US")} (${play.accuracy.toFixed(2)}%), [watch the replay](${SITE}/replays/${play.sha256})`,
        color: levelColour(play.level),
        image: { url: "attachment://podium.png" },
        footer: { text: "Verified replay" },
        timestamp: new Date(play.date).toISOString(),
      },
    ],
    files: [await file(`/og/plays/${id}/${play.level}.png`, "podium.png")],
  };
}

const ping = (roles: string[], news: string): MessageCreateOptions => ({
  content: `${roles.map((role) => `<@&${role}>`).join(" ")} — ${news}`,
  allowedMentions: { roles },
});

// embeds of the same url are shown as one, their images side by side
async function release(note: Extract<Post, { t: "release" }>): Promise<MessageCreateOptions> {
  const url = `${SITE}/releases/${note.slug}`;
  const [first, ...others] = note.posters.map((poster) => ({
    url,
    image: { url: `attachment://${poster}` },
  }));
  return {
    ...(note.phigrospp
      ? ping([config.STABLE_ROLE, config.BETA_ROLE], `version ${note.phigrospp} released!`)
      : ping([config.SITE_ROLE], "phigros.tools was updated!")),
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

const beta = ({ version }: Extract<Post, { t: "beta" }>): MessageCreateOptions => ({
  ...ping([config.BETA_ROLE], `beta ${version} released!`),
  embeds: [
    {
      title: releaseTag({ phigrospp: version }),
      url: `https://github.com/ggmolly/PhigrosPlusPlus/releases/tag/v${version}`,
      description: `Betas get new features first and may have bugs: tell us about them in <#${config.BUGS_CHANNEL}>.`,
      color: GOLD,
      fields: [BETA],
    },
  ],
});

// the card is drawn when the bot reads the post, so it shows what the player uploaded by then
async function newcomer(joined: Extract<Post, { t: "player" }>): Promise<MessageCreateOptions> {
  return {
    embeds: [
      {
        title: `${joined.player} joined phigros.tools`,
        url: `${SITE}/players/${joined.id}`,
        description: `Add them as a friend in Phigros++ with **${escapeMarkdown(joined.player)}**.`,
        color: GLOW,
        image: { url: "attachment://card.png" },
        timestamp: new Date(joined.date).toISOString(),
      },
    ],
    files: [await file(`/og/player/${joined.id}.png`, "card.png")],
  };
}

const SHADOW_BANNED = 0xff9a3c; // the shadow banned chip of /admin
const BANNED = 0xe5484d; // BANNED of src/punishments.ts

function punishment(p: Extract<Post, { t: "punishment" }>): MessageCreateOptions {
  return {
    embeds: [
      {
        title: `${p.player} was ${p.kind === "ban" ? "banned" : "shadow banned"}`,
        description: [
          p.message,
          p.permanent ? "Permanent" : `Until <t:${Math.floor(p.expires / 1000)}:f>`,
          p.noSync && "Sync stopped",
          p.devices && "Devices blocked",
        ]
          .filter(Boolean)
          .join("\n"),
        url: `${SITE}/admin?tab=tools&player=${p.id}`,
        color: p.kind === "ban" ? BANNED : SHADOW_BANNED,
        footer: { text: `By ${p.by}` },
        timestamp: new Date(p.date).toISOString(),
      },
    ],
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

// a button's id names the error (its source, its id and the Phigros++ version that told it)
const marks = (of: string, said?: { fixed: boolean; label: string }) => [
  {
    type: ComponentType.ActionRow as const,
    components: said
      ? [
          {
            type: ComponentType.Button as const,
            style: said.fixed ? ButtonStyle.Success : ButtonStyle.Secondary,
            label: said.label.slice(0, 80),
            custom_id: "marked",
            disabled: true,
          },
          {
            type: ComponentType.Button as const,
            style: ButtonStyle.Secondary,
            label: "Mark as new again",
            custom_id: `new ${of}`,
          },
        ]
      : [
          {
            type: ComponentType.Button as const,
            style: ButtonStyle.Secondary,
            label: "Mark as read",
            custom_id: `read ${of}`,
          },
          {
            type: ComponentType.Button as const,
            style: ButtonStyle.Success,
            label: "Fixed in the next release",
            custom_id: `fixed ${of}`,
          },
        ],
  },
];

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
    components: marks(`${told.source} ${told.id} ${told.place.phigrospp ?? ""}`.trimEnd()),
  };
}

const CHANNELS = {
  rank: config.RANKS_CHANNEL,
  release: config.RELEASES_CHANNEL,
  beta: config.RELEASES_CHANNEL,
  error: config.ERRORS_CHANNEL,
  punishment: config.BANS_CHANNEL,
  player: config.NEWCOMERS_CHANNEL,
};

// the roadmap's own are bot/roadmap.ts's
export async function send(client: Client, post: Exclude<Post, { t: "idea" | "stage" | "erase" }>) {
  const message =
    post.t === "rank"
      ? await rank(post)
      : post.t === "release"
        ? await release(post)
        : post.t === "beta"
          ? beta(post)
          : post.t === "player"
            ? await newcomer(post)
            : post.t === "punishment"
              ? punishment(post)
              : error(post);
  await ((await client.channels.fetch(CHANNELS[post.t])) as SendableChannels).send(message);
}

export async function mark(asked: ButtonInteraction) {
  await asked.deferUpdate();
  const [state = "", ...of] = asked.customId.split(" ");
  const [source = "", id = "", version = ""] = of;
  const by = `@${asked.user.username}`;
  const marked = await ask("mark", {
    source,
    id,
    state: state === "new" ? "" : (state as "read" | "fixed"),
    version,
    by,
  });
  await asked.editReply({
    components: marks(
      of.join(" "),
      state === "new"
        ? undefined
        : {
            fixed: state === "fixed",
            label: state === "read" ? `Read by ${by}` : `Fixed after ${marked.version} by ${by}`,
          },
    ),
  });
}

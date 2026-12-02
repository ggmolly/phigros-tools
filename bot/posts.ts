import type { Client, MessageCreateOptions, SendableChannels } from "discord.js";
import type { Post } from "../src/bot";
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

/** Posts it in its channel. */
export async function send(client: Client, post: Post) {
  const [channel, message] =
    post.t === "rank"
      ? [config.RANKS_CHANNEL, await rank(post)]
      : [config.RELEASES_CHANNEL, await release(post)];
  await ((await client.channels.fetch(channel)) as SendableChannels).send(message);
}

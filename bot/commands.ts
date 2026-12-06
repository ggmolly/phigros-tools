import {
  type ApplicationCommandDataResolvable,
  ApplicationCommandOptionType,
  type BaseMessageOptions,
  type ChatInputCommandInteraction,
  type Interaction,
  MessageFlags,
} from "discord.js";
import { LEVELS } from "../src/modules";
import { SITE } from "../src/site";
import { mark } from "./posts";
import { ask, file, levelColour } from "./site";

// what players ask the bot. it knows nothing itself: the site is asked (server/bot.ts), and the cards are the
// pages' own link previews, sent with the answer
const text = (name: string, description: string, more: object) => ({
  name,
  description,
  type: ApplicationCommandOptionType.String as const,
  required: true,
  ...more,
});

export const COMMANDS: ApplicationCommandDataResolvable[] = [
  {
    name: "player",
    description: "Show a player's card",
    options: [text("name", "Their name, or name#number", { autocomplete: true })],
  },
  {
    name: "chart",
    description: "Show a chart's best plays",
    options: [
      text("song", "The song's title or artist", { autocomplete: true }),
      text("level", "The chart's level", {
        choices: LEVELS.map((name) => ({ name, value: name })),
      }),
    ],
  },
  { name: "rooms", description: "List the open multiplayer rooms" },
];

// a text is said to who asked only. a card takes a moment to draw, so Discord is first told an answer comes
const REPLIES: Record<
  string,
  (asked: ChatInputCommandInteraction) => Promise<BaseMessageOptions | string>
> = {
  async player(asked) {
    const player = await ask("player", { id: asked.options.getString("name", true) });
    if (!player) return "No player was found: pick one from the list as you type.";
    await asked.deferReply();
    return {
      embeds: [
        {
          title: player.name,
          url: `${SITE}/players/${player.id}`,
          description: `${player.rank ? `#${player.rank} with` : "With"} an RKS of ${player.rks.toFixed(2)}`,
          image: { url: "attachment://card.jpg" },
        },
      ],
      files: [await file(`/og/player/${player.id}.jpg`, "card.jpg")],
    };
  },
  async chart(asked) {
    const song = asked.options.getString("song", true);
    const level = asked.options.getString("level", true);
    const chart = await ask("chart", { song, level });
    if (!chart) return "That song has no such chart: pick one from the list as you type.";
    await asked.deferReply();
    const id = encodeURIComponent(song);
    return {
      embeds: [
        {
          title: `${chart.title} [${level} ${chart.constant.toFixed(1)}]`,
          url: `${SITE}/charts/${id}/plays/${level}`,
          description: `${chart.plays.toLocaleString("en-US")} players ranked`,
          color: levelColour(level),
          image: { url: "attachment://card.jpg" },
        },
      ],
      files: [await file(`/og/plays/${id}/${level}.jpg`, "card.jpg")],
    };
  },
  async rooms() {
    const rooms = await ask("rooms");
    if (!rooms.length) return "No room is open right now.";
    const lines = rooms.map(({ id, name, locked, playing, players, chart }) => {
      const state = locked
        ? "needs a password"
        : `${playing ? "playing" : "waiting on"} ${chart?.song ?? "a chart"}`;
      return `- [${name}](${SITE}/rooms/${id}): ${players} player${players === 1 ? "" : "s"}, ${state}`;
    });
    return {
      embeds: [{ title: "Open rooms", url: `${SITE}/rooms`, description: lines.join("\n") }],
    };
  },
};

// also suggests the players or songs that what is typed in a command may mean
export async function answer(asked: Interaction) {
  if (asked.isAutocomplete()) {
    const q = asked.options.getFocused();
    const found = await ask(asked.commandName === "player" ? "players" : "songs", { q });
    await asked.respond(found.map(({ id, name }) => ({ name: name.slice(0, 100), value: id })));
  } else if (asked.isChatInputCommand()) {
    const reply = await REPLIES[asked.commandName]!(asked);
    if (typeof reply === "string")
      await asked.reply({ content: reply, flags: MessageFlags.Ephemeral });
    else await (asked.deferred ? asked.editReply(reply) : asked.reply(reply));
  } else if (asked.isButton()) await mark(asked);
}

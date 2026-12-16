import { assertBodySize, type H3Event, HTTPError } from "nitro/h3";
import { verifySignature } from "../auth";
import { config } from "../config";
import { log } from "../log";
import { limiter } from "../socket";
import { ACCOUNT } from "./account";
import { type CommandName, TREE } from "./commands";
import { type Answer, EPHEMERAL, edit, type Interaction, type User } from "./discord";
import { REPLAYS } from "./replays";
import { SCORES } from "./scores";
import { COMPLETE, SITE_ANSWERS } from "./site";
import { type Link, linkOf, seenIn } from "./users";
import { addUse } from "./uses";
import { WORDS as t, type Words } from "./words";

type OptionName = keyof Words["options"];

export interface Asked {
  command: CommandName;
  user: User;
  guild?: string;
  token: string;
  application_id: string;
  link: Link;
  text(name: OptionName): string | undefined;
  number(name: OptionName): number | undefined;
  flag(name: OptionName): boolean | undefined;
}

export type Answers<Name extends CommandName> = Record<Name, (asked: Asked) => Promise<Answer>>;

const ANSWERS: Answers<CommandName> = { ...ACCOUNT, ...SITE_ANSWERS, ...SCORES, ...REPLAYS };

// what the bot says instead of answering, by its text, so the admin page tells why people got no card
const REFUSALS = new Map(
  (
    [
      "needLink",
      "noPlayer",
      "noSong",
      "noChart",
      "noReplay",
      "noPlays",
      "noFavourites",
      "hiddenFavourites",
      "noRooms",
      "noTips",
      "notLinked",
      "serverOnly",
    ] as const
  ).map((key) => [t.say[key], key]),
);

// a card takes a moment to draw: a dozen a minute is plenty for one person
const limited = limiter({ card: 12, text: 40, complete: 120 });

async function askedOf(interaction: Interaction): Promise<Asked> {
  const user = (interaction.member?.user ?? interaction.user)!;
  const link = await linkOf(user.id);
  const options = interaction.data?.options ?? [];
  const value = (name: string) => options.find((option) => option.name === name)?.value;
  return {
    command: interaction.data?.name as CommandName,
    user,
    guild: interaction.guild_id,
    token: interaction.token,
    application_id: interaction.application_id,
    link,
    text: (name) => (value(name) === undefined ? undefined : String(value(name))),
    number: (name) => value(name) as number | undefined,
    flag: (name) => value(name) as boolean | undefined,
  };
}

// Discord signs each request with the application's key, a bad signature gets 401 as it expects
export async function interacted(event: H3Event) {
  if (!config.discord_key) throw HTTPError.status(404);
  assertBodySize(event, 65_536);
  const body = await event.req.text();
  const signature = event.req.headers.get("x-signature-ed25519");
  const timestamp = event.req.headers.get("x-signature-timestamp");
  if (
    !signature ||
    !timestamp ||
    !verifySignature(
      Buffer.from(config.discord_key, "hex"),
      Buffer.from(timestamp + body),
      Buffer.from(signature, "hex"),
    )
  )
    throw HTTPError.status(401);
  const interaction: Interaction = JSON.parse(body);
  if (interaction.type === 1) return { type: 1 };
  const asked = await askedOf(interaction);
  const { command, user } = asked;
  if (!Object.hasOwn(TREE, command)) throw HTTPError.status(400);
  if (interaction.type === 4) {
    const focused = interaction.data!.options!.find((option) => option.focused)!;
    const found = limited(user.id, "complete")
      ? []
      : await COMPLETE[focused.name as keyof typeof COMPLETE](String(focused.value), asked);
    return {
      type: 8,
      data: {
        choices: found
          .slice(0, 25)
          .map(({ name, value }) => ({ name: name.slice(0, 100), value: value.slice(0, 100) })),
      },
    };
  }
  const started = Date.now();
  const used = (outcome: string) => addUse(interaction, asked, outcome, Date.now() - started);
  if (limited(user.id, TREE[command].kind)) {
    used("slow");
    return { type: 4, data: { content: t.say.slow, flags: EPHEMERAL } };
  }
  // awaited so the asker counts in their own server's ranking
  if (asked.guild && asked.link.player) await seenIn(asked.guild, user.id);
  log.info("discord.command", {
    command,
    linked: !!asked.link.player,
    guild: !!asked.guild,
  });
  const answer = await ANSWERS[command](asked);
  if (typeof answer === "string") {
    used(REFUSALS.get(answer) ?? "text");
    return { type: 4, data: { content: answer, flags: EPHEMERAL } };
  }
  if (typeof answer === "object") {
    used("text");
    const { ephemeral, ...reply } = answer;
    return { type: 4, data: { ...reply, flags: ephemeral ? EPHEMERAL : 0 } };
  }
  // Discord waits 3 seconds for an answer, a card is sent once drawn
  answer()
    .then(
      (reply) => {
        used("card");
        return reply;
      },
      (error) => {
        used("failed");
        log.error("discord.command.failed", { command, error });
        return { content: t.say.failed };
      },
    )
    .then((reply) => edit(asked, reply))
    .catch((error) => log.warn("discord.edit.failed", { command, error }));
  return { type: 5 };
}

import {
  BADGE_COLOURS,
  BADGES,
  CARD_KINDS,
  DISCORD_LOCALES,
  LAYOUTS,
  RANK_SCOPES,
  RANK_SHOWS,
  STYLES,
  THEMES,
} from "../../src/discord";
import { LOCALE_NAME, LOCALES } from "../../src/i18n/locales";
import { type Messages, messagesOf } from "../../src/i18n/messages";
import { en } from "../../src/i18n/messages/en";
import { LEVELS } from "../../src/modules";

type OptionName = keyof Messages["discord"]["options"];
type Choices = readonly string[] | readonly { name: string; value: string }[];
interface Option {
  name: OptionName;
  type: number;
  required?: boolean;
  autocomplete?: boolean;
  choices?: Choices;
  min_value?: number;
  max_value?: number;
}
interface Command {
  kind: "card" | "text";
  options?: Option[];
}

const STRING = 3;
const INTEGER = 4;
const BOOLEAN = 5;
const NUMBER = 10;

const text = (name: OptionName, more?: Partial<Option>): Option => ({
  name,
  type: STRING,
  ...more,
});
const pick = (name: OptionName, choices: Choices, required = false) =>
  text(name, { choices, required });
const found = (name: OptionName, required = false) => text(name, { autocomplete: true, required });
const flag = (name: OptionName): Option => ({ name, type: BOOLEAN });
const number = (name: OptionName, min?: number, max?: number, type = NUMBER): Option => ({
  name,
  type,
  min_value: min,
  max_value: max,
});

const player = found("player");
const level = pick("level", LEVELS);
const page = number("page", 1, undefined, INTEGER);
const count = number("count", 33, 99, INTEGER);
const style = (card: keyof typeof LAYOUTS) => pick("style", LAYOUTS[card]);
const list = (card: keyof typeof LAYOUTS): Command => ({
  kind: "card",
  options: [player, count, style(card)],
});

// what the bot answers. names are English for everyone, their descriptions follow the client's language
export const TREE = {
  link: { kind: "text" },
  unlink: { kind: "text", options: [flag("forget")] },
  settings: {
    kind: "text",
    options: [
      pick(
        "language",
        LOCALES.map((locale) => ({ name: LOCALE_NAME[locale], value: locale })),
      ),
      pick("theme", THEMES),
      found("background"),
      pick("badge", BADGES),
      pick("badge_colour", BADGE_COLOURS),
      pick("rank_scope", RANK_SCOPES),
      pick("rank_show", RANK_SHOWS),
      flag("analysis"),
      flag("skills"),
      flag("stats"),
      flag("sd_phi"),
    ],
  },
  layout: {
    kind: "text",
    options: [pick("card", CARD_KINDS, true), pick("style", STYLES, true)],
  },
  help: { kind: "text" },
  about: { kind: "text" },
  tips: { kind: "text" },
  rooms: { kind: "text" },
  chart: {
    kind: "card",
    options: [found("song", true), level, pick("board", ["all", "verified", "mods"])],
  },
  fan: { kind: "card", options: [found("chart", true)] },
  room: { kind: "card", options: [found("room", true)] },
  replay: { kind: "card", options: [text("id"), player] },
  mods: { kind: "card", options: [found("mod")] },
  docs: { kind: "text", options: [found("query", true)] },
  firsts: { kind: "text", options: [player] },
  b30: {
    kind: "card",
    options: [player, count, style("b30"), number("accuracy", 0, 100)],
  },
  fc30: list("fc30"),
  x30: list("x30"),
  ct30: list("ct30"),
  best: { kind: "text", options: [player, number("count", 1, 99, INTEGER)] },
  song: { kind: "card", options: [found("song", true), level, player] },
  progress: {
    kind: "card",
    options: [
      player,
      found("chapter"),
      number("difficulty", 1, 17, INTEGER),
      number("min", 0, 20),
      number("max", 0, 20),
      level,
    ],
  },
  charts: {
    kind: "card",
    options: [
      { ...number("min", 0, 20), required: true },
      number("max", 0, 20),
      level,
      player,
      page,
    ],
  },
  suggest: { kind: "card", options: [player] },
  profile: { kind: "card", options: [player, style("profile")] },
  history: { kind: "card", options: [player, style("history")] },
  skills: { kind: "card", options: [player] },
  heatmap: { kind: "card", options: [player, text("id")] },
  recent: { kind: "card", options: [player] },
  compare: { kind: "card", options: [found("player", true), found("with")] },
  leaderboard: {
    kind: "card",
    options: [pick("by", ["rks", "points"]), pick("scope", ["global", "server"]), page],
  },
} as const satisfies Record<keyof Messages["discord"]["commands"], Command>;
export type CommandName = keyof typeof TREE;

// Discord's language codes but English, each with what it says
const localized = (said: (messages: Messages) => string) =>
  Object.fromEntries(
    Object.entries(DISCORD_LOCALES)
      .filter(([, locale]) => locale !== "en")
      .map(([code, locale]) => [code, said(messagesOf(locale))]),
  );

const choicesOf = (choices: Choices) =>
  choices.map((choice) => (typeof choice === "string" ? { name: choice, value: choice } : choice));

// the commands as Discord registers them, usable in servers, the bot's DMs and group DMs once installed
export const commands = () =>
  Object.entries(TREE).map(([name, command]: [string, Command]) => ({
    name,
    description: en.discord.commands[name as CommandName],
    description_localizations: localized((m) => m.discord.commands[name as CommandName]),
    integration_types: [0, 1],
    contexts: [0, 1, 2],
    options: command.options?.map(({ choices, ...option }) => ({
      ...option,
      description: en.discord.options[option.name],
      description_localizations: localized((m) => m.discord.options[option.name]),
      ...(choices && { choices: choicesOf(choices) }),
    })),
  }));

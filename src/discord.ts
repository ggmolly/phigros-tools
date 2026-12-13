import type { Locale } from "./i18n/locales";

// what the public bot's users choose with /settings and /layout (server/interactions)
export const CARD_KINDS = ["b30", "fc30", "x30", "ct30", "history", "profile"] as const;
export type CardKind = (typeof CARD_KINDS)[number];
const LIST = ["classic", "table", "portrait"] as const;
export const LAYOUTS = {
  b30: LIST,
  fc30: LIST,
  x30: LIST,
  ct30: LIST,
  profile: LIST,
  history: ["classic", "timeline", "summary"],
} as const satisfies Record<CardKind, readonly string[]>;
export const STYLES = [...LIST, ...LAYOUTS.history] as const;
export const THEMES = ["default", "star"] as const;
export const BADGES = ["average", "top", "rank", "none"] as const;
export const BADGE_COLOURS = ["red", "gold", "blue", "green"] as const;
export const RANK_SCOPES = ["all", "band", "both"] as const;
export const RANK_SHOWS = ["place", "percent"] as const;

export interface DiscordSettings {
  language?: Locale;
  theme?: (typeof THEMES)[number];
  // a song id or "random", unset is the profile's own
  background?: string;
  layouts?: Partial<Record<CardKind, string>>;
  badge?: (typeof BADGES)[number];
  badgeColour?: (typeof BADGE_COLOURS)[number];
  rankScope?: (typeof RANK_SCOPES)[number];
  rankShow?: (typeof RANK_SHOWS)[number];
  analysis?: boolean;
  skills?: boolean;
  stats?: boolean;
  sdNoPhi?: boolean;
}

export const SETTING_DEFAULTS: Required<
  Omit<DiscordSettings, "language" | "background" | "layouts">
> = {
  theme: "default",
  badge: "average",
  badgeColour: "blue",
  rankScope: "all",
  rankShow: "place",
  analysis: true,
  skills: true,
  stats: true,
  sdNoPhi: false,
};

// Discord's languages the site speaks, Malay only through /settings
export const DISCORD_LOCALES: Record<string, Locale> = {
  "en-US": "en",
  "en-GB": "en",
  fr: "fr",
  "es-ES": "es",
  "es-419": "es",
  it: "it",
  de: "de",
  "zh-CN": "zh",
  "zh-TW": "zh-Hant",
  ja: "ja",
  ko: "ko",
  vi: "vi",
  id: "id",
};

import { SITE } from "../../src/site";
import { config } from "../config";
import { WORDS as t } from "./words";

// what Discord sends and takes, the few fields the bot reads (discord.js stays with Geopelia)
export interface Option {
  name: string;
  type: number;
  value?: string | number | boolean;
  focused?: boolean;
}
export interface User {
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
}
export interface Interaction {
  type: 1 | 2 | 4;
  id: string;
  token: string;
  application_id: string;
  data?: { name: string; options?: Option[] };
  guild_id?: string;
  // 0 a server, 1 the bot's DM, 2 a group DM
  context?: 0 | 1 | 2;
  // "0" when the server installed the bot, "1" when the user did
  authorizing_integration_owners?: Record<string, string>;
  member?: { user: User };
  user?: User;
}
export interface Reply {
  content?: string;
  embeds?: object[];
  components?: object[];
  files?: { name: string; data: Uint8Array }[];
  ephemeral?: true;
}
// a text is said to who asked only, a function is a card drawn after Discord was told an answer comes
export type Answer = string | Reply | (() => Promise<Reply>);

export const EPHEMERAL = 64;
const ACCENT = 0x8fdcff;

export async function edit(
  asked: Pick<Interaction, "application_id" | "token">,
  { files = [], ephemeral: _, ...reply }: Reply,
) {
  const form = new FormData();
  form.append(
    "payload_json",
    JSON.stringify({
      ...reply,
      attachments: files.map((file, id) => ({ id, filename: file.name })),
    }),
  );
  files.forEach((file, i) => {
    form.append(`files[${i}]`, new Blob([file.data as Uint8Array<ArrayBuffer>]), file.name);
  });
  const response = await fetch(
    `${config.discord_api}/webhooks/${asked.application_id}/${asked.token}/messages/@original`,
    { method: "PATCH", body: form },
  );
  if (!response.ok) throw new Error(`discord: HTTP ${response.status}`);
}

export const button = (label: string, url: string) => ({ type: 2, style: 5, label, url });
export const buttons = (...links: [label: string, url: string][]) => [
  { type: 1, components: links.map(([label, url]) => button(label, url)) },
];

// the stripe of a card linking to a banned player's page, BANNED of src/punishments.ts
export const stripe = (profile: { punishment: unknown }) =>
  profile.punishment ? { color: 0xe5484d } : {};

export const LINES = 5; // the plays, charts or players an embed links to

// what a player or an author named something, whose characters would make Markdown
export const plain = (text: string) => text.replace(/[\\*_~`|[\]<>]/g, "\\$&");
export const linked = (text: string, path: string) => `[${plain(text)}](${SITE}${path})`;

interface Embed {
  title: string;
  color?: number;
  // its lines, those with nothing to say left out
  lines: (string | false | null | undefined)[];
  // a page's path, or its address on another host
  path?: string;
}

const embed = ({ lines, path, ...shown }: Embed) => ({
  color: ACCENT,
  ...shown,
  url: path && new URL(path, SITE).href,
  description: lines.filter(Boolean).join("\n"),
});

export const said = (shown: Embed): Reply => ({ embeds: [embed(shown)] });

// every card comes with a way to its page and to the game
export const card = (png: Uint8Array, path: string, shown: Omit<Embed, "path">): Reply => ({
  files: [{ name: "card.png", data: png }],
  embeds: [{ ...embed({ ...shown, path }), image: { url: "attachment://card.png" } }],
  components: buttons([t.say.open, new URL(path, SITE).href], [t.say.get, `${SITE}/phigrospp`]),
});

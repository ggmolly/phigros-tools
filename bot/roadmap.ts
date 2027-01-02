import {
  type AnyThreadChannel,
  type Client,
  Events,
  escapeMarkdown,
  type ForumChannel,
  type Message,
  MessageFlags,
} from "discord.js";
import { log } from "../server/log";
import type { Post } from "../src/bot";
import { type Kind, STAGES, stageInk } from "../src/roadmap";
import { SITE } from "../src/site";
import { config } from "./config";
import { ask, file } from "./site";

// the roadmap's two forums: each of their threads is told to the site as it is (server/roadmap.ts), with a card
// under it that links to its page. a thread's stage is its tag, named as the stage

const FORUMS: Record<string, Kind> = {
  [config.SUGGESTIONS_CHANNEL]: "suggestions",
  [config.BUGS_CHANNEL]: "bugs",
};
const kindOf = (thread: AnyThreadChannel) => FORUMS[thread.parentId ?? ""];
const tagsOf = (thread: AnyThreadChannel) => (thread.parent as ForumChannel).availableTags;

// how the first line of a thread opened for a profile ends: read back to know whose it is
const FROM = `posted this from [phigros.tools](<${SITE}/players/`;
const from = (line: string) =>
  line.includes(FROM) ? line.slice(line.lastIndexOf(FROM) + FROM.length, -3) : undefined;

async function card(thread: AnyThreadChannel, kind: Kind, stage: (typeof STAGES)[Kind][number]) {
  return {
    embeds: [
      {
        title: thread.name,
        url: `${SITE}/roadmap/${thread.id}`,
        description:
          kind === "suggestions"
            ? "This is on the roadmap. Players signed in on phigros.tools upvote it there, reactions here aren't counted."
            : "This bug is on the roadmap, which says where its fix stands.",
        color: Number.parseInt(stageInk(kind, stage)[0].slice(1), 16),
        image: { url: "attachment://idea.png" },
      },
    ],
    files: [await file(`/og/roadmap/${thread.id}.png`, "idea.png")],
  };
}

// newest first, as Discord gives them
async function messagesOf(thread: AnyThreadChannel) {
  const all: Message[] = [];
  for (let before: string | undefined; ; before = all.at(-1)!.id) {
    const page = await thread.messages.fetch({ limit: 100, before });
    all.push(...page.values());
    if (page.size < 100) return all;
  }
}

async function tell(client: Client<true>, thread: AnyThreadChannel) {
  const kind = kindOf(thread);
  if (!kind) return;
  const messages = await messagesOf(thread);
  // a thread's first message has the thread's id
  const starter = messages.find((message) => message.id === thread.id);
  const [first = "", ...rest] = starter?.content.split("\n") ?? [];
  const own = starter?.author.id === client.user.id;
  const player = own ? from(first) : undefined;
  // a thread the bot opened for nobody is a notice of the forum, not an idea
  if (own && !player) return;
  const names = tagsOf(thread)
    .filter((tag) => thread.appliedTags.includes(tag.id))
    .map((tag) => tag.name.toLowerCase());
  // the furthest of its tags, New without any
  const stage = STAGES[kind].findLast((each) => names.includes(each)) ?? "new";
  const { reply, moved } = await ask("idea", {
    id: thread.id,
    kind,
    title: thread.name,
    url: thread.url,
    stage,
    starter: starter
      ? {
          body: player ? rest.join("\n").trim() : starter.content,
          created: starter.createdTimestamp,
          by: player ? { player } : { discord: starter.author.id, name: starter.author.username },
        }
      : null,
    // what players wrote: no system message, nothing of the bot's, nothing without text
    replies: messages
      .filter(
        (message) =>
          message !== starter &&
          !message.system &&
          message.author.id !== client.user.id &&
          message.content,
      )
      .map((message) => ({
        id: message.id,
        discord: message.author.id,
        name: message.author.username,
        body: message.content,
        at: message.createdTimestamp,
        edited: message.editedTimestamp,
      })),
  });
  // a closed thread isn't opened again for a card, and one without its first message gets none
  if (thread.archived || !starter) return;
  if (!reply) {
    // silent, so its poster isn't notified for a card
    const sent = await thread.send({
      ...(await card(thread, kind, stage)),
      flags: MessageFlags.SuppressNotifications,
    });
    await ask("replied", { id: thread.id, reply: sent.id });
  } else if (moved)
    await thread.messages.edit(reply, { ...(await card(thread, kind, stage)), attachments: [] });
}

// one at a time, or two events of a new thread would each put a card under it
let turn: Promise<unknown> = Promise.resolve();
const sync = (client: Client<true>, thread: AnyThreadChannel) => {
  turn = turn
    .then(() => tell(client, thread))
    .catch((error) => log.warn("roadmap.sync.failed", { thread: thread.id, error }));
  return turn;
};

async function archived(forum: ForumChannel) {
  const all: AnyThreadChannel[] = [];
  for (let before: AnyThreadChannel | undefined; ; before = all.at(-1)) {
    const page = await forum.threads.fetchArchived({ limit: 100, before });
    all.push(...page.threads.values());
    if (!page.hasMore) return all;
  }
}

// follows the forums from now on, after telling the site every thread as it is and which ones are gone
// a message posted, edited or deleted tells its whole thread again, so the site never keeps what Discord lost
export async function watch(client: Client<true>) {
  const changed = ({ channelId }: { channelId: string }) => {
    const thread = client.channels.cache.get(channelId);
    if (thread?.isThread()) void sync(client, thread);
  };
  // the bot's own card isn't told
  client.on(Events.MessageCreate, (message) => {
    if (message.author.id !== client.user.id) changed(message);
  });
  client.on(Events.MessageUpdate, (_, message) => changed(message));
  client.on(Events.MessageDelete, changed);
  client.on(Events.MessageBulkDelete, (_, channel) => changed({ channelId: channel.id }));
  client.on(Events.ThreadUpdate, (_, thread) => void sync(client, thread));
  client.on(Events.ThreadDelete, (thread) => {
    if (kindOf(thread))
      ask("gone", { id: thread.id }).catch((error) => log.warn("roadmap.gone.failed", { error }));
  });
  const guild = await client.guilds.fetch(config.GUILD);
  const threads = [...(await guild.channels.fetchActiveThreads()).threads.values()];
  for (const id of Object.keys(FORUMS))
    threads.push(...(await archived((await client.channels.fetch(id)) as ForumChannel)));
  const found = threads.filter(kindOf);
  for (const thread of found) await sync(client, thread);
  const ids = new Set(found.map((thread) => thread.id));
  for (const id of await ask("ideas")) if (!ids.has(id)) await ask("gone", { id });
  log.info("roadmap.caught-up", { threads: found.length });
}

// a post made on the site becomes a thread tagged New, its first line naming the profile. a failed telling is
// only logged: the post is never made twice, and the next start tells the thread
export async function open(client: Client<true>, post: Extract<Post, { t: "idea" }>) {
  const forum = (await client.channels.fetch(
    post.kind === "bugs" ? config.BUGS_CHANNEL : config.SUGGESTIONS_CHANNEL,
  )) as ForumChannel;
  const thread = await forum.threads.create({
    name: post.title,
    message: {
      content: `**${escapeMarkdown(post.name)}** ${FROM}${post.player}>):\n\n${post.body}`,
    },
    appliedTags: [forum.availableTags.find((tag) => tag.name.toLowerCase() === "new")!.id],
  });
  await sync(client, thread);
}

// the stage's tag replaces the other stages' ones, any other tag stays
export async function move(client: Client<true>, post: Extract<Post, { t: "stage" }>) {
  const thread = (await client.channels.fetch(post.id)) as AnyThreadChannel;
  const stages: readonly string[] = STAGES[kindOf(thread)!];
  const tags = tagsOf(thread);
  const kept = thread.appliedTags.filter(
    (id) => !stages.includes(tags.find((tag) => tag.id === id)!.name.toLowerCase()),
  );
  if (thread.archived) await thread.setArchived(false);
  await thread.setAppliedTags([
    ...kept,
    tags.find((tag) => tag.name.toLowerCase() === post.stage)!.id,
  ]);
}

// needs Manage Messages for a reply, Manage Threads for a thread
export async function erase(client: Client<true>, post: Extract<Post, { t: "erase" }>) {
  const thread = (await client.channels.fetch(post.id)) as AnyThreadChannel;
  if (post.message) await thread.messages.delete(post.message);
  else await thread.delete();
}

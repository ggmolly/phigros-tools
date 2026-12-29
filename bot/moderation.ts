import {
  type APIModalInteractionResponseCallbackData,
  ApplicationCommandType,
  AuditLogEvent,
  type ButtonInteraction,
  ButtonStyle,
  type Client,
  ComponentType,
  type ContextMenuCommandInteraction,
  Events,
  type Guild,
  type GuildTextBasedChannel,
  MessageFlags,
  type ModalSubmitInteraction,
  PermissionFlagsBits,
  RESTJSONErrorCodes,
  type SendableChannels,
  TextInputStyle,
  type User,
} from "discord.js";
import { log } from "../server/log";
import type { DiscordKind } from "../src/punishments";
import { SITE } from "../src/site";
import { config } from "./config";
import { RULES } from "./rules";
import { ask } from "./site";

// admins punish someone from a right click on them or on their message (Apps, Punish), or from what the guard found
// (bot/guard.ts). the site keeps every punishment (server/punishments.ts) and shows the timeouts and bans on
// /punishments
// needs Moderate Members, Ban Members, Manage Messages and View Audit Log, and a role above the members'

const HOUR = 3_600_000;
export const YELLOW = 0xf5c94a;
export const ORANGE = 0xff9a3c;
export const RED = 0xe5484d;
const SANCTIONS: Record<
  string,
  { label: string; kind: DiscordKind; color: number; lasts?: number }
> = {
  warning: { label: "Warning", kind: "warning", color: YELLOW },
  hour: { label: "Timeout for 1 hour", kind: "timeout", color: ORANGE, lasts: HOUR },
  day: { label: "Timeout for 1 day", kind: "timeout", color: ORANGE, lasts: 24 * HOUR },
  week: { label: "Timeout for 1 week", kind: "timeout", color: ORANGE, lasts: 168 * HOUR },
  // the longest Discord takes
  month: { label: "Timeout for 4 weeks", kind: "timeout", color: ORANGE, lasts: 672 * HOUR },
  ban: { label: "Ban", kind: "ban", color: RED },
};

const COMMANDS = ([ApplicationCommandType.Message, ApplicationCommandType.User] as const).map(
  (type) => ({
    type,
    name: "Punish",
    defaultMemberPermissions: PermissionFlagsBits.ModerateMembers,
  }),
);

const NEEDED = [
  PermissionFlagsBits.ModerateMembers,
  PermissionFlagsBits.BanMembers,
  PermissionFlagsBits.ManageMessages,
];

// undefined for what Discord doesn't have anymore: someone who left, a deleted message, a lifted ban
const GONE: unknown[] = [
  RESTJSONErrorCodes.UnknownMember,
  RESTJSONErrorCodes.UnknownMessage,
  RESTJSONErrorCodes.UnknownBan,
];
const found = <T>(asked: Promise<T>) =>
  asked.catch((error) => {
    if (GONE.includes(error.code)) return undefined;
    throw error;
  });
const memberOf = (guild: Guild, user: string) => found(guild.members.fetch({ user, force: true }));

const form = (id: string, name: string, message: boolean) =>
  ({
    custom_id: id,
    title: `Punish ${name}`.slice(0, 45),
    components: [
      {
        type: ComponentType.Label,
        label: "Rule broken",
        component: {
          type: ComponentType.StringSelect,
          custom_id: "rule",
          options: RULES.map(({ title }, at) => ({
            label: `${at + 1}. ${title}`,
            value: String(at),
          })),
        },
      },
      {
        type: ComponentType.Label,
        label: "Punishment",
        component: {
          type: ComponentType.StringSelect,
          custom_id: "sanction",
          options: Object.entries(SANCTIONS).map(([value, { label }]) => ({ label, value })),
        },
      },
      {
        type: ComponentType.Label,
        label: "Details",
        description: "They read it, and so does everyone on phigros.tools for a timeout or a ban",
        component: {
          type: ComponentType.TextInput,
          custom_id: "details",
          style: TextInputStyle.Paragraph,
          max_length: 300,
          required: false,
        },
      },
      ...(message
        ? [
            {
              type: ComponentType.Label as const,
              label: "Delete the message",
              component: {
                type: ComponentType.Checkbox as const,
                custom_id: "delete",
                default: true,
              },
            },
          ]
        : []),
    ],
  }) satisfies APIModalInteractionResponseCallbackData;

// what replaces the buttons of what the guard found once an admin answered
export const answered = (label: string) => [
  {
    type: ComponentType.ActionRow as const,
    components: [
      {
        type: ComponentType.Button as const,
        style: ButtonStyle.Secondary as const,
        label: label.slice(0, 80),
        custom_id: "answered",
        disabled: true,
      },
    ],
  },
];

export async function choose(asked: ContextMenuCommandInteraction<"cached">) {
  const message = asked.isMessageContextMenuCommand() ? asked.targetMessage : undefined;
  const user = message?.author ?? (await asked.client.users.fetch(asked.targetId));
  return open(asked, user, message ? [message.channelId, message.id] : []);
}

// the form's id names who it's about, and the channel and the id of the message when there's one
export async function open(
  asked: ContextMenuCommandInteraction<"cached"> | ButtonInteraction<"cached">,
  user: User,
  message: string[],
) {
  const refuse = (content: string) => asked.reply({ content, flags: MessageFlags.Ephemeral });
  if (!asked.appPermissions.has(NEEDED))
    return refuse("The bot's role needs Timeout Members, Ban Members and Manage Messages.");
  if (user.bot) return refuse("Bots can't be punished.");
  const member = await memberOf(asked.guild, user.id);
  if (member && (member.roles.cache.has(config.ADMIN_ROLE) || !member.manageable))
    return refuse("They're an admin, or their role is above the bot's.");
  const id = ["punish", user.id, ...message].join(" ");
  return asked.showModal(form(id, user.username, message.length > 0));
}

export async function punish(asked: ModalSubmitInteraction<"cached">) {
  await asked.deferReply({ flags: MessageFlags.Ephemeral });
  const { client, guild, fields } = asked;
  const [, id = "", channelId, messageId] = asked.customId.split(" ");
  const { label, kind, color, lasts } = SANCTIONS[fields.getStringSelectValues("sanction")[0]!]!;
  const { title } = RULES[Number(fields.getStringSelectValues("rule")[0])]!;
  const details = fields.getTextInputValue("details").trim();
  const reason = details ? `${title}: ${details}` : title;
  const by = asked.user.username;
  const audit = `${reason} (by ${by})`;
  const user = await client.users.fetch(id);
  const member = await memberOf(guild, id);
  if (lasts && !member) return asked.editReply("They left the server, only a ban reaches them.");
  const channel = channelId && ((await client.channels.fetch(channelId)) as GuildTextBasedChannel);
  const message = channel ? await found(channel.messages.fetch(messageId!)) : undefined;

  // told first, a bot can't write to someone it banned. their direct messages may be closed
  const shown = kind === "warning" ? "" : `\nIt shows on ${SITE}/punishments.`;
  const told = await user.send(`**${label}** on ${guild.name}\n${reason}${shown}`).then(
    () => true,
    () => false,
  );
  if (lasts) await member!.timeout(lasts, audit);
  else if (kind === "ban") await guild.bans.create(id, { reason: audit });
  const { before } = await ask("punished", {
    discord: id,
    name: user.username,
    kind,
    message: reason,
    until: lasts ? Date.now() + lasts : null,
    by,
  });

  const untold = "Their direct messages are closed: they weren't told.";
  await ((await client.channels.fetch(config.BANS_CHANNEL)) as SendableChannels).send({
    embeds: [
      {
        title: `${user.username}: ${label}`,
        description: [`<@${id}>`, reason, !told && untold].filter(Boolean).join("\n"),
        color,
        fields: [
          { name: "Punished before", value: before === 1 ? "Once" : `${before} times` },
          // kept here, as the message may be deleted
          ...(message?.content
            ? [{ name: `In <#${channelId}>`, value: message.content.slice(0, 1024) }]
            : []),
        ],
        footer: { text: `By ${by}` },
        timestamp: new Date().toISOString(),
      },
    ],
  });
  if (message && fields.getCheckbox("delete")) await found(message.delete());
  if (asked.isFromMessage())
    await asked.message.edit({ components: answered(`${label} by @${by}`) });
  return asked.editReply(`${user.username}: ${label}. ${told ? "They were told." : untold}`);
}

// what an admin ended on Discord ends on the site: for everyone when the bot starts, then for who it's about
async function settle(guild: Guild, who?: string) {
  for (const { id, discord: user, kind } of await ask("running")) {
    if (who && user !== who) continue;
    const over =
      kind === "ban"
        ? !(await found(guild.bans.fetch({ user, force: true })))
        : (await memberOf(guild, user))?.isCommunicationDisabled() === false;
    if (over) await ask("lifted", { id });
  }
}

export async function moderate(client: Client<true>) {
  client.on(Events.GuildAuditLogEntryCreate, ({ action, targetId }, guild) => {
    if (action === AuditLogEvent.MemberBanRemove || action === AuditLogEvent.MemberUpdate)
      settle(guild, targetId!).catch((error) => log.warn("moderation.settle.failed", { error }));
  });
  await client.application.commands.set(COMMANDS, config.GUILD);
  await settle(await client.guilds.fetch(config.GUILD));
}

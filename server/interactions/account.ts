import { type CardKind, type DiscordSettings, LAYOUTS, SETTING_DEFAULTS } from "../../src/discord";
import { tagOf } from "../../src/plays";
import { SITE } from "../../src/site";
import { player } from "../players";
import { buttons } from "./discord";
import type { Answers, Asked } from "./index";
import { createCode, saveSettings, unlink } from "./users";
import { WORDS as t } from "./words";

// /settings options and the setting each one sets
const SETTINGS = {
  theme: "theme",
  background: "background",
  badge: "badge",
  badge_colour: "badgeColour",
  rank_scope: "rankScope",
  rank_show: "rankShow",
  analysis: "analysis",
  skills: "skills",
  stats: "stats",
  sd_phi: "sdNoPhi",
} as const satisfies Record<string, keyof DiscordSettings>;

const FLAGS: Record<string, true> = { analysis: true, skills: true, stats: true, sd_phi: true };

const listed = ({ settings }: Asked["link"]) =>
  Object.entries({ ...SETTING_DEFAULTS, ...settings, layouts: undefined })
    .filter(([, value]) => value !== undefined)
    .concat(Object.entries(settings.layouts ?? {}).map(([card, style]) => [`/${card}`, style]))
    .map(([name, value]) => `${name}: ${value}`)
    .join("\n");

export const ACCOUNT: Answers<"link" | "unlink" | "settings" | "layout"> = {
  async link({ link, user, token }) {
    const linked = link.player && (await player(link.player));
    if (linked) return t.say.already(tagOf(linked));
    const code = await createCode(user, token);
    return {
      content: t.say.link(`${code.slice(0, 4)}-${code.slice(4)}`),
      components: buttons(
        [t.say.approve, `${SITE}/link#${code}`],
        [t.say.get, `${SITE}/phigrospp`],
      ),
      ephemeral: true,
    };
  },
  async unlink({ link, user, flag }) {
    const forget = flag("forget") ?? false;
    if (!link.player && !forget) return t.say.notLinked;
    await unlink(user.id, forget);
    return forget ? t.say.forgot : t.say.unlinked;
  },
  async settings(asked) {
    const { link, user } = asked;
    const changed = Object.entries(SETTINGS).filter(([option]) =>
      asked.text(option as keyof typeof SETTINGS),
    );
    if (!changed.length) return listed(link);
    const settings: DiscordSettings = { ...link.settings };
    for (const [option, setting] of changed) {
      const value = asked.text(option as keyof typeof SETTINGS)!;
      Object.assign(settings, { [setting]: FLAGS[option] ? value === "true" : value });
    }
    if (settings.background === "profile") delete settings.background;
    await saveSettings(user.id, user.username, settings);
    return `${t.say.saved}\n${listed({ ...link, settings })}`;
  },
  async layout({ link, user, text }) {
    const card = text("card") as CardKind;
    const style = text("style")!;
    const styles: readonly string[] = LAYOUTS[card];
    if (!styles.includes(style)) return t.say.noLayout(`/${card}`, styles.join(", "));
    await saveSettings(user.id, user.username, {
      ...link.settings,
      layouts: { ...link.settings.layouts, [card]: style },
    });
    return t.say.saved;
  },
};

import { and, desc, eq } from "drizzle-orm";
import { score7 } from "../../src/components/primitives";
import { type ReplayInfo, tagOf } from "../../src/plays";
import { renderReplayCard } from "../cards/chart";
import { themeOf } from "../cards/theme";
import { renderTouchCard } from "../cards/touch";
import { db } from "../db";
import { fanReplayInfo } from "../fancharts";
import { keyOf } from "../players";
import { replayInfo } from "../replays";
import { replays } from "../schema";
import { songTitle, touchesBy, touchesOf } from "./data";
import { card, linked, stripe } from "./discord";
import type { Answers, Asked } from "./index";
import { standing, subject } from "./site";
import { WORDS as t } from "./words";

const SHA256 = /[0-9a-f]{64}/;

// the replay a link or id names, else the subject's newest verified one. a string is what to answer instead
async function replayOf(asked: Asked) {
  const typed = asked.text("id")?.match(SHA256)?.[0];
  if (typed) return typed;
  const profile = await subject(asked);
  if (typeof profile === "string") return profile;
  const [newest] = await db
    .select({ sha256: replays.sha256 })
    .from(replays)
    .where(and(eq(replays.key, (await keyOf(profile.player.id))!), eq(replays.status, "verified")))
    .orderBy(desc(replays.created))
    .limit(1);
  return newest?.sha256 ?? t.say.noReplay;
}

const infoOf = async (sha256: string) =>
  (await replayInfo(sha256)) ?? (await fanReplayInfo(sha256));

const titled = (info: ReplayInfo) =>
  `${info.fan?.title ?? songTitle(info.song)} [${info.level}] ${score7(info.total)}`;

// who played it and when, then how it went
const facts = ({ player, date, accuracy, maxcombo, perfect, good, bad, miss }: ReplayInfo) => [
  `${linked(tagOf(player), `/players/${player.id}`)}, <t:${Math.floor(date / 1000)}:f>`,
  `**${accuracy.toFixed(2)}%** · ${t.card.maxCombo} ${maxcombo}`,
  `Perfect ${perfect} · Good ${good} · Bad ${bad} · Miss ${miss}`,
];

export const REPLAYS: Answers<"replay" | "heatmap"> = {
  replay: async (asked) => {
    const sha256 = await replayOf(asked);
    if (!SHA256.test(sha256)) return sha256;
    const info = await infoOf(sha256);
    if (!info) return t.say.noReplay;
    return async () =>
      card(await renderReplayCard(info), `/replays/${sha256}`, {
        title: titled(info),
        lines: facts(info),
      });
  },
  heatmap: async (asked) => {
    const { link } = asked;
    const typed = asked.text("id")?.match(SHA256)?.[0];
    if (typed) {
      const info = await infoOf(typed);
      if (!info) return t.say.noReplay;
      return async () => {
        const touches = await touchesOf(typed);
        if (!touches) return { content: t.say.noReplay };
        const title = titled(info);
        const png = await renderTouchCard({
          grid: [...touches.grid],
          bins: [...touches.bins],
          timing: touches.timing,
          title: `${tagOf(info.player)} · ${title}`,
          theme: themeOf(link.settings),
        });
        return card(png, `/replays/${typed}`, { title, lines: facts(info) });
      };
    }
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const touches = await touchesBy((await keyOf(profile.player.id))!);
    if (!touches) return t.say.noReplay;
    return async () => {
      const png = await renderTouchCard({
        grid: [...touches.grid],
        bins: [...touches.bins],
        timing: touches.timing,
        title: `${tagOf(profile.player)} · ${t.card.replays(touches.count)}`,
        theme: themeOf(link.settings, profile),
      });
      return card(png, `/players/${profile.player.id}`, {
        title: tagOf(profile.player),
        lines: [standing(profile), t.card.replays(touches.count)],
        ...stripe(profile),
      });
    };
  },
};

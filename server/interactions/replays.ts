import { and, desc, eq } from "drizzle-orm";
import { score7 } from "../../src/components/primitives";
import { tagOf } from "../../src/plays";
import { renderReplayCard } from "../cards/chart";
import { themeOf } from "../cards/theme";
import { renderTouchCard } from "../cards/touch";
import { db } from "../db";
import { fanReplayInfo } from "../fancharts";
import { keyOf } from "../players";
import { replayInfo } from "../replays";
import { replays } from "../schema";
import { songTitle, touchesBy, touchesOf } from "./data";
import { card } from "./discord";
import type { Answers, Asked } from "./index";
import { subject } from "./site";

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
  return newest?.sha256 ?? asked.t.say.noReplay;
}

const infoOf = async (sha256: string) =>
  (await replayInfo(sha256)) ?? (await fanReplayInfo(sha256));

export const REPLAYS: Answers<"replay" | "heatmap"> = {
  replay: async (asked) => {
    const sha256 = await replayOf(asked);
    if (!SHA256.test(sha256)) return sha256;
    const info = await infoOf(sha256);
    if (!info) return asked.t.say.noReplay;
    return async () =>
      card(asked.t, await renderReplayCard(info), `/replays/${sha256}`, {
        title: `${info.fan?.title ?? songTitle(info.song)} [${info.level}] ${score7(info.total)}`,
        description: tagOf(info.player),
      });
  },
  heatmap: async (asked) => {
    const { t, locale, link } = asked;
    const typed = asked.text("id")?.match(SHA256)?.[0];
    if (typed) {
      const info = await infoOf(typed);
      if (!info) return t.say.noReplay;
      return async () => {
        const touches = await touchesOf(typed);
        if (!touches) return { content: t.say.noReplay };
        const title = `${info.fan?.title ?? songTitle(info.song)} [${info.level}] ${score7(info.total)}`;
        const jpeg = await renderTouchCard({
          grid: [...touches.grid],
          bins: [...touches.bins],
          timing: touches.timing,
          title: `${tagOf(info.player)} · ${title}`,
          theme: themeOf(link.settings),
          locale,
        });
        return card(t, jpeg, `/replays/${typed}`, { title, description: tagOf(info.player) });
      };
    }
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const touches = await touchesBy((await keyOf(profile.player.id))!);
    if (!touches) return t.say.noReplay;
    return async () => {
      const jpeg = await renderTouchCard({
        grid: [...touches.grid],
        bins: [...touches.bins],
        timing: touches.timing,
        title: `${tagOf(profile.player)} · ${t.card.replays(touches.count)}`,
        theme: themeOf(link.settings, profile),
        locale,
      });
      return card(t, jpeg, `/players/${profile.player.id}`, {
        title: `${tagOf(profile.player)}: ${t.commands.heatmap}`,
        description: t.card.replays(touches.count),
      });
    };
  },
};

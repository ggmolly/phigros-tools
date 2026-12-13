import {
  canonicalChapter,
  catalogChartTotals,
  catalogSong,
  catalogSongs,
  catalogTotal,
  constantOf,
  songLevels,
} from "../../src/catalog";
import { dataAmount, rankOf } from "../../src/components/primitives";
import { type CardKind, LAYOUTS, SETTING_DEFAULTS } from "../../src/discord";
import {
  blankChart,
  type ChartMetric,
  goalCandidates,
  type ListKind,
  listOf,
  nextGoal,
  type RankingResult,
  skillProfile,
  songsOf,
  spread,
  targetSuggestions,
} from "../../src/metrics";
import { countLevels, LEVELS } from "../../src/modules";
import { type PlayerProfile, tagOf } from "../../src/plays";
import { SITE } from "../../src/site";
import { today } from "../cache";
import {
  type ProgressRow,
  renderChartsCard,
  renderCompareCard,
  renderProgressCard,
  renderRankingCard,
  renderRecentCard,
  renderSongCard,
  renderTargetsCard,
  type Side,
} from "../cards/grid";
import { type HistoryDay, renderHistoryCard } from "../cards/history";
import { renderInfoCard } from "../cards/info";
import { badgeColour, type Layout, type Row, renderListCard } from "../cards/list";
import { renderSkillsCard, strongAndWeak } from "../cards/skills";

import { themeOf } from "../cards/theme";
import { keyOf } from "../players";
import { playerRanking } from "../replays";
import { home } from "../session";
import {
  newBests,
  notesOf,
  peers,
  rankingOfProfile,
  serverRanking,
  similarity,
  skillWeights,
  songStats,
  songTitle,
} from "./data";
import { card, type Reply } from "./discord";
import type { Answers, Asked } from "./index";
import { songOf, subject } from "./site";

const PAGE = 30; // charts a /charts page shows
const RANKED = 10; // players a /leaderboard page shows
const DAYS = 10; // days /history shows, with as many new bests each

const counting = (profile: PlayerProfile) =>
  profile.top.filter((play) => play.status !== "declared");

const styleOf = (asked: Asked, kind: CardKind) => {
  const styles: readonly string[] = LAYOUTS[kind];
  const style = asked.text("style") ?? asked.link.settings.layouts?.[kind];
  return style && styles.includes(style) ? style : styles[0]!;
};

const playerCard = (asked: Asked, profile: PlayerProfile, jpeg: Buffer, title: string): Reply =>
  card(asked.t, jpeg, `/players/${profile.player.id}`, {
    title: `${tagOf(profile.player)}: ${title}`,
    description: `RKS ${profile.rks.toFixed(2)}${profile.rank ? `, #${profile.rank}` : ""}`,
  });

async function skillsOf(ranking: RankingResult) {
  const weights = await skillWeights();
  return skillProfile(ranking.charts, (chart, skill) => weights.get(chart.key)?.[skill]);
}

const TITLES = { b30: "best", fc30: "fc", x30: "good", ct30: "climb" } as const;

// /b30, /fc30, /x30 and /ct30: one card, the charts each keeps
const list = (kind: ListKind) => async (asked: Asked) => {
  const profile = await subject(asked);
  if (typeof profile === "string") return profile;
  const { t, locale, link } = asked;
  const settings = { ...SETTING_DEFAULTS, ...link.settings };
  const minAccuracy = kind === "b30" ? (asked.number("accuracy") ?? 0) : 0;
  const ranking = rankingOfProfile(profile, minAccuracy);
  const { phi, rows } = listOf(kind, ranking, notesOf);
  const shown = rows.slice(0, (asked.number("count") ?? 33) - phi.length);
  if (!phi.length && !shown.length) return t.say.noPlays;
  const badged = kind === "b30" && settings.badge !== "none";
  return async () => {
    const charts = [...phi, ...shown];
    const pushes = new Map(
      kind === "b30"
        ? goalCandidates(ranking, nextGoal(ranking.rankingScore)).map((goal) => [
            goal.key,
            goal.targetAccuracy,
          ])
        : [],
    );
    const peered = badged
      ? await peers(
          Buffer.from((await keyOf(profile.player.id))!).toString("hex"),
          profile.rks,
          charts.map((chart) => ({ song: chart.songId, level: chart.level })),
        )
      : undefined;
    const rowOf = (chart: ChartMetric): Row => ({
      chart,
      push: pushes.get(chart.key),
      gap: kind === "ct30" ? chart.constant - ranking.rankingScore : undefined,
      peer: peered?.get(`${chart.songId}:${chart.level}`),
    });
    const skills =
      kind === "b30" && settings.skills ? strongAndWeak(await skillsOf(ranking)) : undefined;
    const jpeg = await renderListCard({
      kind,
      layout: styleOf(asked, kind) as Layout,
      locale,
      theme: themeOf(link.settings, profile),
      day: today(),
      player: profile.player,
      rks: profile.rks,
      rank: profile.rank,
      challenge: profile.progress?.challenge ?? null,
      phi: phi.map(rowOf),
      rows: shown.map(rowOf),
      minAccuracy: minAccuracy || undefined,
      stats: settings.stats
        ? {
            cleared: profile.stats.cleared,
            fc: profile.stats.fc,
            phi: profile.stats.phi,
            total: catalogTotal,
          }
        : undefined,
      analysis:
        kind === "b30" && settings.analysis && charts.length >= 33
          ? spread((settings.sdNoPhi ? shown : charts).map((chart) => chart.rks))
          : undefined,
      skills: skills && {
        best: skills.best.map((s) => t.card.skill[s.skill]),
        worst: skills.worst.map((s) => t.card.skill[s.skill]),
      },
      badge: badged
        ? {
            kind: settings.badge,
            colour: badgeColour(settings.badgeColour),
            scope: settings.rankScope,
            show: settings.rankShow,
          }
        : undefined,
    });
    return playerCard(asked, profile, jpeg, t.card[TITLES[kind]]);
  };
};

// the catalog's ranked charts, each with the player's record when they have one
function chartsOf(ranking: RankingResult, keep: (chart: ChartMetric) => boolean) {
  const played = new Map(ranking.charts.map((chart) => [chart.key, chart]));
  return catalogSongs.flatMap((song) =>
    song.unranked
      ? []
      : song.constants.flatMap((constant, index) => {
          if (constant === null) return [];
          const blank = blankChart(song, index, constant);
          const chart = played.get(blank.key) ?? blank;
          return keep(chart) ? [chart] : [];
        }),
  );
}

// a score and Full Combo standing for each grade the profile card counts, the blue V first
const GRADES: [number, boolean][] = [
  [1_000_000, false],
  [960_000, true],
  [960_000, false],
  [920_000, false],
  [880_000, false],
  [820_000, false],
  [700_000, false],
  [0, false],
];

export const SCORES: Answers<
  | "b30"
  | "fc30"
  | "x30"
  | "ct30"
  | "best"
  | "song"
  | "progress"
  | "charts"
  | "suggest"
  | "profile"
  | "history"
  | "skills"
  | "recent"
  | "compare"
  | "leaderboard"
> = {
  b30: list("b30"),
  fc30: list("fc30"),
  x30: list("x30"),
  ct30: list("ct30"),
  best: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const ranking = rankingOfProfile(profile);
    const charts = [
      ...ranking.phi.map((chart, i) => [`φ${i + 1}`, chart] as const),
      ...ranking.charts
        .slice(0, asked.number("count") ?? 27)
        .map((chart, i) => [`B${i + 1}`, chart] as const),
    ];
    if (!charts.length) return asked.t.say.noPlays;
    let text = "";
    for (const [label, c] of charts) {
      const line = `${label} ${c.title} [${c.level} ${c.constant.toFixed(1)}] ${String(c.score).padStart(7, "0")} ${c.accuracy.toFixed(2)}% ${c.rks.toFixed(2)}\n`;
      if (text.length + line.length > 1900) break;
      text += line;
    }
    return {
      content: `**${tagOf(profile.player)}** RKS ${profile.rks.toFixed(2)}\n\`\`\`\n${text}\`\`\``,
    };
  },
  song: async (asked) => {
    const { t, locale, link } = asked;
    const song = songOf(asked);
    if (!song) return t.say.noSong;
    const levels: string[] = songLevels(song.id);
    const level = asked.text("level") ?? levels.at(-1)!;
    if (!levels.includes(level)) return t.say.noChart;
    const profile = await subject(asked);
    if (typeof profile === "string" && profile !== t.say.needLink) return profile;
    const shown = typeof profile === "string" ? undefined : profile;
    return async () => {
      const jpeg = await renderSongCard({
        song,
        level,
        player: shown?.player,
        records: (shown ? counting(shown) : [])
          .filter((play) => play.song === song.id)
          .map(({ level, score, accuracy, fc }) => ({ level, score, accuracy, fc })),
        stats: await songStats(song.id),
        theme: themeOf(link.settings, shown),
        locale,
      });
      return card(t, jpeg, `/charts/${encodeURIComponent(song.id)}`, {
        title: `${song.title} [${level} ${constantOf(song, level)!.toFixed(1)}]`,
        description: song.artist,
      });
    };
  },
  progress: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { t, locale, link } = asked;
    const chapter = asked.text("chapter");
    const level = asked.text("level");
    const difficulty = asked.number("difficulty");
    const [min, max] =
      difficulty !== undefined
        ? [difficulty, difficulty + 0.9]
        : [asked.number("min") ?? 0, asked.number("max") ?? 99];
    const ranking = rankingOfProfile(profile);
    const charts = chartsOf(
      ranking,
      (chart) =>
        (!level || chart.level === level) &&
        (!chapter ||
          canonicalChapter(catalogSong(chart.songId)!.chapter) === canonicalChapter(chapter)) &&
        chart.constant >= min - 1e-9 &&
        chart.constant <= max + 1e-9,
    );
    if (!charts.length) return t.say.noChart;
    const levels = LEVELS.filter((name) => charts.some((chart) => chart.level === name));
    // a row per whole difficulty, or per tenth when the range is under one
    const fine = max - min < 1;
    const bucket = (constant: number) =>
      fine ? Math.round(constant * 10) / 10 : Math.floor(constant + 1e-9);
    const buckets = [...new Set(charts.map((chart) => bucket(chart.constant)))].sort(
      (a, b) => b - a,
    );
    const cell = (shown: ChartMetric[]) =>
      shown.length
        ? {
            played: shown.filter((chart) => chart.accuracy > 0).length,
            total: shown.length,
            fc: shown.filter((chart) => chart.fc).length,
            phi: shown.filter((chart) => chart.phi).length,
          }
        : null;
    const rows: ProgressRow[] = [
      ...buckets.map((b) => ({
        label: fine ? b.toFixed(1) : String(b),
        cells: levels.map((name) =>
          cell(charts.filter((chart) => chart.level === name && bucket(chart.constant) === b)),
        ),
      })),
      {
        label: "Σ",
        cells: levels.map((name) => cell(charts.filter((chart) => chart.level === name))),
      },
    ];
    return async () =>
      playerCard(
        asked,
        profile,
        await renderProgressCard({
          levels,
          rows,
          player: profile.player,
          theme: themeOf(link.settings, profile),
          locale,
        }),
        t.card.progress,
      );
  },
  charts: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { t, locale, link } = asked;
    const min = asked.number("min")!;
    const max = asked.number("max") ?? min;
    const level = asked.text("level");
    const page = asked.number("page") ?? 1;
    const all = chartsOf(
      rankingOfProfile(profile),
      (chart) =>
        (!level || chart.level === level) &&
        chart.constant >= min - 1e-9 &&
        chart.constant <= max + 1e-9,
    ).sort((a, b) => b.constant - a.constant || a.title.localeCompare(b.title));
    const charts = all.slice((page - 1) * PAGE, page * PAGE);
    if (!charts.length) return t.say.noChart;
    const pages = Math.ceil(all.length / PAGE);
    return async () =>
      playerCard(
        asked,
        profile,
        await renderChartsCard({
          charts,
          note: `${min.toFixed(1)} – ${max.toFixed(1)}${level ? ` ${level}` : ""} · ${page}/${pages}`,
          player: profile.player,
          theme: themeOf(link.settings, profile),
          locale,
        }),
        t.card.charts,
      );
  },
  suggest: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { t, locale, link } = asked;
    return async () => {
      const ranking = rankingOfProfile(profile);
      const targets = targetSuggestions(ranking, nextGoal(ranking.rankingScore), {
        similarity: await similarity(),
      });
      if (!targets.length) return { content: t.say.noPlays };
      return playerCard(
        asked,
        profile,
        await renderTargetsCard({
          targets,
          player: profile.player,
          theme: themeOf(link.settings, profile),
          locale,
        }),
        t.card.targets,
      );
    };
  },
  profile: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { t, locale, link } = asked;
    return async () => {
      const top = counting(profile);
      const levels = countLevels(songsOf(top));
      const money = (await home(profile.player.id))?.document?.gameProgress.money;
      const amount = money && dataAmount(money);
      const grades = GRADES.map(([score, fc]) => ({ score, fc, count: 0 }));
      for (const play of top) {
        const rank = rankOf(play.score, play.fc);
        grades.find((g) => rankOf(g.score, g.fc) === rank && g.fc === (rank === "V" && play.fc))!
          .count++;
      }
      const jpeg = await renderInfoCard({
        layout: styleOf(asked, "profile") as "classic" | "table" | "portrait",
        theme: themeOf(link.settings, profile),
        locale,
        player: profile.player,
        rks: profile.rks,
        rank: profile.rank,
        points: profile.points,
        pointsRank: profile.pointsRank,
        challenge: profile.progress?.challenge ?? null,
        data: amount ? `${amount.value}${amount.unit}` : null,
        levels: levels.map((counts, i) => ({ ...counts, total: catalogChartTotals[i]! })),
        grades,
        stats: profile.stats,
        joined: profile.joined,
        trend: profile.history.map((day) => day.rks),
        curve: Array.from(
          { length: 61 },
          (_, i) => rankingOfProfile(profile, 70 + i / 2).rankingScore,
        ),
      });
      return playerCard(asked, profile, jpeg, t.commands.profile);
    };
  },
  history: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { t, locale, link } = asked;
    const rows = await newBests((await keyOf(profile.player.id))!);
    if (!rows.length) return t.say.noPlays;
    return async () => {
      const rksOn = new Map(profile.history.map((day) => [day.day, day.rks]));
      const byDay = new Map<string, HistoryDay>();
      for (const best of rows) {
        const day = new Date(best.at).toISOString().slice(0, 10);
        if (!byDay.has(day) && byDay.size >= DAYS) break;
        const entry = byDay.get(day) ?? {
          day,
          rks: rksOn.get(day) ?? null,
          change: null,
          rows: [],
        };
        const song = catalogSong(best.song);
        if (entry.rows.length < DAYS)
          entry.rows.push({
            ...best,
            title: songTitle(best.song),
            constant: (song && constantOf(song, best.level)) ?? null,
          });
        byDay.set(day, entry);
      }
      const days = [...byDay.values()];
      const history = profile.history;
      for (const day of days) {
        const at = history.findIndex((h) => h.day === day.day);
        if (at > 0) day.change = history[at]!.rks - history[at - 1]!.rks;
      }
      const from = days.at(-1)!.day;
      const jpeg = await renderHistoryCard({
        layout: styleOf(asked, "history") as "classic" | "timeline" | "summary",
        theme: themeOf(link.settings, profile),
        locale,
        player: profile.player,
        days,
        trend: history.filter((h) => h.day >= from).map((h) => h.rks),
      });
      return playerCard(asked, profile, jpeg, t.card.history);
    };
  },
  skills: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { t, locale, link } = asked;
    return async () =>
      playerCard(
        asked,
        profile,
        await renderSkillsCard({
          scores: await skillsOf(rankingOfProfile(profile)),
          player: profile.player,
          theme: themeOf(link.settings, profile),
          locale,
        }),
        t.commands.skills,
      );
  },
  recent: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { t, locale, link } = asked;
    const plays = profile.recent.items;
    if (!plays.length) return t.say.noPlays;
    const titles = plays.map((play) => play.fan?.title ?? songTitle(play.song));
    return async () => {
      const reply = playerCard(
        asked,
        profile,
        await renderRecentCard({
          plays,
          titles,
          player: profile.player,
          theme: themeOf(link.settings, profile),
          locale,
        }),
        t.card.recent,
      );
      const replays = plays
        .map(
          (play, i) =>
            play.replay && `[${titles[i]} [${play.level}]](${SITE}/replays/${play.replay})`,
        )
        .filter(Boolean)
        .slice(0, 5);
      if (replays.length) Object.assign(reply.embeds![0]!, { description: replays.join("\n") });
      return reply;
    };
  },
  compare: async (asked) => {
    const first = await subject(asked, "player");
    if (typeof first === "string") return first;
    const second = await subject(asked, "with");
    if (typeof second === "string") return second;
    const { t, locale, link } = asked;
    return async () => {
      const mine = new Map(
        counting(first).map((play) => [`${play.song}:${play.level}`, play.score]),
      );
      const both = counting(second).flatMap((play) => {
        const score = mine.get(`${play.song}:${play.level}`);
        return score === undefined
          ? []
          : [{ title: songTitle(play.song), level: play.level, by: score - play.score }];
      });
      const sideOf = (profile: PlayerProfile, sign: 1 | -1): Side => ({
        profile,
        wins: both.filter((b) => b.by * sign > 0).length,
        best: both
          .filter((b) => b.by * sign > 0)
          .sort((a, b) => (b.by - a.by) * sign)
          .slice(0, 3)
          .map((b) => ({ ...b, by: Math.abs(b.by) })),
      });
      const jpeg = await renderCompareCard({
        sides: [sideOf(first, 1), sideOf(second, -1)],
        shared: both.length,
        theme: themeOf(link.settings, first),
        locale,
      });
      return card(t, jpeg, `/players/${first.player.id}`, {
        title: `${tagOf(first.player)} · ${tagOf(second.player)}`,
      });
    };
  },
  leaderboard: async (asked) => {
    const { t, locale, link, guild } = asked;
    const by = (asked.text("by") ?? "rks") as "rks" | "points";
    const server = asked.text("scope") === "server";
    const page = asked.number("page") ?? 1;
    if (server && !guild) return t.say.serverOnly;
    const { players, count } = server
      ? await serverRanking(guild!, by, RANKED, (page - 1) * RANKED)
      : await playerRanking(RANKED, (page - 1) * RANKED, "", false, by);
    if (!players.length) return t.say.noPlays;
    const title = server ? t.card.server : t.card.players;
    return async () =>
      card(
        t,
        await renderRankingCard({
          ranked: players,
          by,
          title,
          theme: themeOf(link.settings),
          locale,
        }),
        `/leaderboard?${by === "points" ? "by=points&" : ""}page=${page}`,
        { title, description: `${page}/${Math.max(1, Math.ceil(count / RANKED))}` },
      );
  },
};

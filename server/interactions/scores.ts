import {
  canonicalChapter,
  catalogChartTotals,
  catalogSong,
  catalogSongs,
  constantOf,
  customBadge,
  customOfChart,
  songCover,
  songLevels,
} from "../../src/catalog";
import { dataAmount, rankOf, score7 } from "../../src/components/primitives";
import { type CardKind, LAYOUTS, SETTING_DEFAULTS } from "../../src/discord";
import { FAN_SITES, fanFile } from "../../src/fancharts";
import {
  blankChart,
  type ChartMetric,
  type ListKind,
  nextGoal,
  pointsAt,
  type RankingResult,
  skillProfile,
  songsOf,
  targetSuggestions,
} from "../../src/metrics";
import { countLevels, LEVELS } from "../../src/modules";
import { type PlayedChart, type PlayerProfile, tagOf } from "../../src/plays";
import { favouritesCard } from "../cards/favourites";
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
import { badgeColour, type Layout, listInput, type Row, renderListCard } from "../cards/list";
import { renderSkillsCard, strongAndWeak } from "../cards/skills";
import { themeOf } from "../cards/theme";
import { renderTopCard, TOP_SHOWN, type TopInput, type TopPlay } from "../cards/top";
import { keyOf } from "../players";
import { playerRanking } from "../replays";
import { home } from "../session";
import {
  declaredOf,
  fanFiles,
  newBests,
  peers,
  rankingOfProfile,
  serverRanking,
  similarity,
  skillWeights,
  songStats,
  songTitle,
} from "./data";
import { card, LINES, linked, type Reply, stripe } from "./discord";
import type { Answers, Asked } from "./index";
import { songFacts, songOf, standing, subject } from "./site";
import { WORDS as t } from "./words";

const PAGE = 30; // charts a /charts page shows
const RANKED = 10; // players a /leaderboard page shows
const DAYS = 10; // days /history shows, with as many new bests each

const styleOf = (asked: Asked, kind: CardKind) => {
  const styles: readonly string[] = LAYOUTS[kind];
  const style = asked.text("style") ?? asked.link.settings.layouts?.[kind];
  return style && styles.includes(style) ? style : styles[0]!;
};

type Paid = PlayerProfile["paid"][number];
const customOf = ({ fan }: Paid) =>
  fan?.site === "phigrospp" ? customOfChart(fan.chart) : undefined;
// where a paying play comes from: the game, a fan site, or a custom chapter by its badge
function tagOfPlay(play: Paid) {
  const custom = customOf(play);
  if (custom) return customBadge(custom);
  return play.fan ? t.card.fan : t.card.official;
}

// a player's card, over where they stand and `more`
const playerCard = (profile: PlayerProfile, png: Buffer, more: string[] = []): Reply =>
  card(png, `/players/${profile.player.id}`, {
    title: tagOf(profile.player),
    lines: [standing(profile), ...more],
    ...stripe(profile),
  });

// the first of these plays with a replay, each leading to it
const replaysOf = (plays: PlayedChart[]) =>
  plays
    .filter(({ replay }) => replay)
    .slice(0, LINES)
    .map(({ fan, song, level, total, accuracy, replay }) => {
      const title = `${fan?.title ?? songTitle(song)} [${level}]`;
      return `${linked(title, `/replays/${replay}`)} ${score7(total)} · ${accuracy.toFixed(2)}%`;
    });

async function skillsOf(ranking: RankingResult) {
  const weights = await skillWeights();
  return skillProfile(ranking.charts, (chart, skill) => weights.get(chart.key)?.[skill]);
}

// /b30, /fc30, /x30 and /ct30: one card, the charts each keeps
const list = (kind: ListKind) => async (asked: Asked) => {
  const profile = await subject(asked);
  if (typeof profile === "string") return profile;
  const settings = { ...SETTING_DEFAULTS, ...asked.link.settings };
  const minAccuracy = kind === "b30" ? (asked.number("accuracy") ?? 0) : 0;
  const { ranking, input } = listInput(profile, kind, styleOf(asked, kind) as Layout, settings, {
    count: asked.number("count"),
    minAccuracy,
  });
  const { phi, rows } = input;
  if (!phi.length && !rows.length) return t.say.noPlays;
  const badged = kind === "b30" && settings.badge !== "none";
  return async () => {
    const peered = badged
      ? await peers(
          Buffer.from((await keyOf(profile.player.id))!).toString("hex"),
          profile.rks,
          [...phi, ...rows].map(({ chart }) => ({ song: chart.songId, level: chart.level })),
        )
      : undefined;
    const withPeer = (row: Row): Row => ({
      ...row,
      peer: peered?.get(`${row.chart.songId}:${row.chart.level}`),
    });
    const skills =
      kind === "b30" && settings.skills ? strongAndWeak(await skillsOf(ranking)) : undefined;
    const png = await renderListCard({
      ...input,
      phi: phi.map(withPeer),
      rows: rows.map(withPeer),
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
    const shown = new Set([...phi, ...rows].map(({ chart }) => chart.key));
    const played = profile.top.filter(({ song, level }) => shown.has(`${song}:${level}`));
    return playerCard(profile, png, replaysOf(played));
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
  | "top"
  | "favorites"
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
    if (!charts.length) return t.say.noPlays;
    const declared = declaredOf(profile);
    let text = "";
    for (const [label, c] of charts) {
      const mark = declared.has(c.key) ? ` ${t.card.declared.toLowerCase()}` : "";
      const line = `${label} ${c.title} [${c.level} ${c.constant.toFixed(1)}] ${String(c.score).padStart(7, "0")} ${c.accuracy.toFixed(2)}% ${c.rks.toFixed(2)}${mark}\n`;
      if (text.length + line.length > 1900) break;
      text += line;
    }
    const rks = ranking.rankingScore;
    const verified =
      Math.abs(rks - profile.rks) >= 0.005 ? ` (${t.card.verified} ${profile.rks.toFixed(2)})` : "";
    return {
      content: `**${tagOf(profile.player)}** RKS ${rks.toFixed(2)}${verified}\n\`\`\`\n${text}\`\`\``,
    };
  },
  song: async (asked) => {
    const { link } = asked;
    const song = songOf(asked);
    if (!song) return t.say.noSong;
    const levels: string[] = songLevels(song.id);
    const level = asked.text("level") ?? levels.at(-1)!;
    if (!levels.includes(level)) return t.say.noChart;
    const profile = await subject(asked);
    if (typeof profile === "string" && profile !== t.say.needLink) return profile;
    const shown = typeof profile === "string" ? undefined : profile;
    return async () => {
      const png = await renderSongCard({
        song,
        level,
        player: shown?.player,
        records: (shown?.top ?? [])
          .filter((play) => play.song === song.id)
          .map(({ level, score, accuracy, fc }) => ({ level, score, accuracy, fc })),
        stats: await songStats(song.id),
        theme: themeOf(link.settings, shown),
      });
      return card(png, `/charts/${encodeURIComponent(song.id)}`, {
        title: `${song.title} [${level} ${constantOf(song, level)!.toFixed(1)}]`,
        lines: [
          ...songFacts(song, level),
          ...replaysOf(
            shown?.top.filter((play) => play.song === song.id && play.level === level) ?? [],
          ),
        ],
      });
    };
  },
  progress: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { link } = asked;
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
        profile,
        await renderProgressCard({
          levels,
          rows,
          player: profile.player,
          theme: themeOf(link.settings, profile),
        }),
      );
  },
  charts: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { link } = asked;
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
        profile,
        await renderChartsCard({
          charts,
          note: `${min.toFixed(1)} – ${max.toFixed(1)}${level ? ` ${level}` : ""} · ${page}/${pages}`,
          player: profile.player,
          theme: themeOf(link.settings, profile),
        }),
      );
  },
  suggest: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { link } = asked;
    return async () => {
      const ranking = rankingOfProfile(profile);
      const targets = targetSuggestions(ranking, nextGoal(ranking.rankingScore), {
        similarity: await similarity(),
      });
      if (!targets.length) return { content: t.say.noPlays };
      return playerCard(
        profile,
        await renderTargetsCard({
          targets,
          player: profile.player,
          theme: themeOf(link.settings, profile),
        }),
        targets.slice(0, LINES).map(({ songId, title, level, constant, targetAccuracy }) => {
          const chart = linked(
            `${title} [${level} ${constant.toFixed(1)}]`,
            `/charts/${encodeURIComponent(songId)}`,
          );
          return `${chart} → ${targetAccuracy >= 100 ? "φ" : `${targetAccuracy.toFixed(2)}%`}`;
        }),
      );
    };
  },
  profile: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { link } = asked;
    return async () => {
      const { top } = profile;
      const levels = countLevels(songsOf(top));
      const money = (await home(profile.player.id))?.document?.gameProgress.money;
      const amount = money && dataAmount(money);
      const grades = GRADES.map(([score, fc]) => ({ score, fc, count: 0 }));
      for (const play of top) {
        const rank = rankOf(play.score, play.fc);
        grades.find((g) => rankOf(g.score, g.fc) === rank && g.fc === (rank === "V" && play.fc))!
          .count++;
      }
      const png = await renderInfoCard({
        layout: styleOf(asked, "profile") as "classic" | "table" | "portrait",
        theme: themeOf(link.settings, profile),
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
        history: profile.history,
        bests: rankingOfProfile(profile).charts,
      });
      return playerCard(profile, png);
    };
  },
  history: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { link } = asked;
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
      const png = await renderHistoryCard({
        layout: styleOf(asked, "history") as "classic" | "timeline" | "summary",
        theme: themeOf(link.settings, profile),
        player: profile.player,
        days,
        trend: history.filter((h) => h.day >= from).map((h) => h.rks),
      });
      return playerCard(profile, png);
    };
  },
  top: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { link } = asked;
    const { paid } = profile;
    if (!paid.length) return t.say.noPlays;
    const layout = styleOf(asked, "top") as TopInput["layout"];
    return async () => {
      const shown = paid.slice(0, TOP_SHOWN[layout]);
      const files = await fanFiles(
        shown.flatMap((play) => (play.fan && play.replay ? [play.replay] : [])),
      );
      const plays = shown.map((play, place): TopPlay => {
        const { fan } = play;
        const custom = customOf(play);
        const file = play.replay && files.get(play.replay);
        return {
          title: fan?.title ?? songTitle(play.song),
          sub: fan && `${fan.charter} · ${FAN_SITES[fan.site]}`,
          tag: fan && tagOfPlay(play),
          level: play.level,
          constant: fan ? fan.worth! : (constantOf(catalogSong(play.song)!, play.level) ?? 0),
          score: play.total,
          accuracy: play.accuracy,
          fc: play.fc,
          rks: play.rks,
          mods: play.mods,
          points: pointsAt(play.rks, place),
          cover: custom
            ? songCover(custom, "full")
            : fan
              ? file
                ? fanFile(file, "cover.jpg")
                : undefined
              : songCover(catalogSong(play.song)!, "full"),
        };
      });
      // every play counts toward the sources, not only those shown
      const sources = new Map<string, number>([[t.card.official, 0]]);
      paid.forEach((play, place) => {
        const source = tagOfPlay(play);
        sources.set(source, (sources.get(source) ?? 0) + pointsAt(play.rks, place));
      });
      return playerCard(
        profile,
        await renderTopCard({
          layout,
          theme: themeOf(link.settings, profile),
          player: profile.player,
          points: profile.points,
          pointsRank: profile.pointsRank,
          rks: profile.rks,
          plays,
          sources: [...sources]
            .filter(([, points]) => points >= 0.5)
            .map(([name, points]) => ({ name, points })),
        }),
        replaysOf(paid),
      );
    };
  },
  favorites: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    if (!profile.favourites) return t.say.hiddenFavourites;
    if (!profile.favourites.length) return t.say.noFavourites;
    return async () =>
      card(
        await favouritesCard(profile, asked.link.settings),
        `/players/${profile.player.id}/favourites`,
        {
          title: `${tagOf(profile.player)} · ${t.card.favourites}`,
          lines: [
            t.card.favouriteCount(profile.favourites!.length, profile.favourites!.length),
            ...profile
              .favourites!.slice(0, LINES)
              .map((song) => linked(songTitle(song), `/charts/${encodeURIComponent(song)}`)),
          ],
          ...stripe(profile),
        },
      );
  },
  skills: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { link } = asked;
    return async () =>
      playerCard(
        profile,
        await renderSkillsCard({
          scores: await skillsOf(rankingOfProfile(profile)),
          player: profile.player,
          theme: themeOf(link.settings, profile),
        }),
      );
  },
  recent: async (asked) => {
    const profile = await subject(asked);
    if (typeof profile === "string") return profile;
    const { link } = asked;
    const plays = profile.recent.items;
    if (!plays.length) return t.say.noPlays;
    const titles = plays.map((play) => play.fan?.title ?? songTitle(play.song));
    return async () =>
      playerCard(
        profile,
        await renderRecentCard({
          plays,
          titles,
          player: profile.player,
          theme: themeOf(link.settings, profile),
        }),
        replaysOf(plays),
      );
  },
  compare: async (asked) => {
    const first = await subject(asked, "player");
    if (typeof first === "string") return first;
    const second = await subject(asked, "with");
    if (typeof second === "string") return second;
    const { link } = asked;
    return async () => {
      const mine = new Map(first.top.map((play) => [`${play.song}:${play.level}`, play.score]));
      const both = second.top.flatMap((play) => {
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
      const png = await renderCompareCard({
        sides: [sideOf(first, 1), sideOf(second, -1)],
        shared: both.length,
        theme: themeOf(link.settings, first),
      });
      return card(png, `/players/${first.player.id}`, {
        title: `${tagOf(first.player)} · ${tagOf(second.player)}`,
        lines: [first, second].map(
          (profile) =>
            `${linked(tagOf(profile.player), `/players/${profile.player.id}`)} ${standing(profile)}`,
        ),
        ...stripe(first),
      });
    };
  },
  leaderboard: async (asked) => {
    const { link, guild } = asked;
    const by = asked.text("by") === "points" ? "points" : "rks";
    const server = asked.text("scope") === "server";
    const page = asked.number("page") ?? 1;
    if (server && !guild) return t.say.serverOnly;
    const { players } = server
      ? await serverRanking(guild!, by, RANKED, (page - 1) * RANKED)
      : await playerRanking(RANKED, (page - 1) * RANKED, "", false, by, "");
    if (!players.length) return t.say.noPlays;
    const title = server ? t.card.server : t.card.players;
    return async () =>
      card(
        await renderRankingCard({
          ranked: players,
          by,
          title,
          theme: themeOf(link.settings),
        }),
        `/leaderboard?${by === "points" ? "by=points&" : ""}page=${page}`,
        {
          title,
          lines: players.slice(0, LINES).map(({ rank, player, rks, points }) => {
            const value = by === "rks" ? rks.toFixed(2) : Math.round(points);
            return `${rank}. ${linked(tagOf(player), `/players/${player.id}`)} **${value}**`;
          }),
        },
      );
  },
};

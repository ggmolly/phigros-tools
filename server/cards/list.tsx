"use no memo";

import { catalogTotal } from "../../src/catalog";
import { score7 } from "../../src/components/primitives";
import { type DiscordSettings, SETTING_DEFAULTS } from "../../src/discord";
import {
  type ChartMetric,
  goalCandidates,
  type ListKind,
  listOf,
  nextGoal,
  songsOf,
  spread,
} from "../../src/metrics";
import { countLevels } from "../../src/modules";
import type { PlayerName, PlayerProfile } from "../../src/plays";
import { today } from "../cache";
import { declaredOf, notesOf, type Peer, rankingOfProfile } from "../interactions/data";
import { WORDS } from "../interactions/words";
import { render } from "./art";
import {
  Challenge,
  column,
  coverOf,
  DIM,
  drawn,
  ellipsis,
  FAINT,
  Level,
  PANEL,
  Para,
  RankGlyph,
  Ribbon,
  Rks,
  row,
  Slanted,
  Stat,
} from "./draw";
import { type Theme, Themed, themeOf } from "./theme";

export type Layout = "classic" | "table" | "portrait";

export interface Row {
  chart: ChartMetric;
  // the accuracy that raises the RKS by 0.01
  push?: number;
  // how far above the RKS its constant is
  gap?: number;
  peer?: Peer;
  declared?: boolean;
}

export interface ListInput {
  kind: ListKind;
  layout: Layout;
  theme: Theme;
  day: string;
  player: PlayerName;
  rks: number;
  // the RKS of verified records alone, when declared ones change it
  verified?: number;
  rank: number | null;
  challenge: number | null;
  phi: Row[];
  rows: Row[];
  minAccuracy?: number;
  stats?: { cleared: number; fc: number; phi: number; total: number };
  analysis?: { mean: number; sd: number; bins: number[] };
  skills?: { best: string[]; worst: string[] };
  badge?: {
    kind: NonNullable<DiscordSettings["badge"]>;
    colour: string;
    scope: NonNullable<DiscordSettings["rankScope"]>;
    show: NonNullable<DiscordSettings["rankShow"]>;
  };
}

// what a card shows of a profile alone, on the site and in the bot, which adds the peers and skills
export function listInput(
  profile: PlayerProfile,
  kind: ListKind,
  layout: Layout,
  settings: DiscordSettings = SETTING_DEFAULTS,
  { count = 33, minAccuracy = 0 } = {},
) {
  const ranking = rankingOfProfile(profile, minAccuracy);
  const { phi, rows } = listOf(kind, ranking, notesOf);
  const shown = rows.slice(0, count - phi.length);
  const charts = [...phi, ...shown];
  const declared = declaredOf(profile);
  const pushes = new Map(
    kind === "b30"
      ? goalCandidates(ranking, nextGoal(ranking.rankingScore)).map((goal) => [
          goal.key,
          goal.targetAccuracy,
        ])
      : [],
  );
  const rowOf = (chart: ChartMetric): Row => ({
    chart,
    push: pushes.get(chart.key),
    gap: kind === "ct30" ? chart.constant - ranking.rankingScore : undefined,
    declared: declared.has(chart.key),
  });
  const input: ListInput = {
    kind,
    layout,
    theme: themeOf(settings, profile),
    day: today(),
    player: profile.player,
    rks: ranking.rankingScore,
    verified:
      !minAccuracy && declared.size && Math.abs(ranking.rankingScore - profile.rks) >= 0.005
        ? profile.rks
        : undefined,
    rank: profile.rank,
    challenge: profile.progress?.challenge ?? null,
    phi: phi.map(rowOf),
    rows: shown.map(rowOf),
    minAccuracy: minAccuracy || undefined,
    stats: settings.stats
      ? countLevels(songsOf(profile.top)).reduce(
          (sum, level) => ({
            cleared: sum.cleared + level.cleared,
            fc: sum.fc + level.fc,
            phi: sum.phi + level.phi,
            total: catalogTotal,
          }),
          { cleared: 0, fc: 0, phi: 0, total: catalogTotal },
        )
      : undefined,
    analysis:
      kind === "b30" && settings.analysis && charts.length >= 33
        ? spread((settings.sdNoPhi ? shown : charts).map((chart) => chart.rks))
        : undefined,
  };
  return { ranking, input };
}

const COLOURS: Record<NonNullable<DiscordSettings["badgeColour"]>, string> = {
  red: "#f0606b",
  gold: "#f5c94a",
  blue: "#4f8df5",
  green: "#5bd68f",
};
export const badgeColour = (colour: DiscordSettings["badgeColour"]) => COLOURS[colour ?? "blue"];

const TITLES = { b30: "best", fc30: "fc", x30: "good", ct30: "climb" } as const;
const WIDTH: Record<Layout, number> = { classic: 1600, table: 1200, portrait: 900 };
const SUMMARY: Record<Layout, number> = { classic: 200, table: 190, portrait: 320 };
// stacked under the player, the skills need a line more
const summaryHeight = ({ layout, skills }: ListInput) =>
  SUMMARY[layout] + (layout === "portrait" && skills ? 30 : 0);

// how the chart's best compares with others, nothing with too few players
function badgeOf(input: ListInput, row: Row): string | undefined {
  const { badge } = input;
  const peer = row.peer;
  if (!badge || !peer || peer.total < 2) return undefined;
  const c = WORDS.card;
  if (badge.kind === "average")
    return peer.bandAccuracy === null
      ? undefined
      : `${peer.bandAccuracy.toFixed(2)}% ${row.chart.accuracy >= peer.bandAccuracy ? c.higher : c.lower}`;
  const place = (above: number, total: number) =>
    badge.kind === "top" || badge.show === "percent"
      ? c.top(Math.max(1, Math.ceil(((above + 1) / total) * 100)))
      : `#${above + 1}/${total}`;
  const all = place(peer.above, peer.total);
  const band = peer.band ? place(peer.bandAbove, peer.band) : undefined;
  if (badge.kind === "top" || badge.scope === "all") return all;
  return badge.scope === "band" ? band : [all, band].filter(Boolean).join(" · ");
}

function extraOf(row: Row) {
  if (row.gap !== undefined) return `+${row.gap.toFixed(2)}`;
  if (row.push === undefined) return undefined;
  return `→ ${row.push >= 100 ? "φ" : `${row.push.toFixed(2)}%`}`;
}

const labelOf = (input: ListInput, index: number) =>
  index < input.phi.length ? `φ${index + 1}` : `B${index - input.phi.length + 1}`;

function Summary({ input, width }: { input: ListInput; width: number }) {
  const c = WORDS.card;
  const stacked = input.layout === "portrait";
  const notes = [
    input.verified !== undefined && `${c.verified} ${input.verified.toFixed(2)}`,
    input.minAccuracy && c.limited(input.minAccuracy.toFixed(2)),
  ].filter(Boolean);
  return (
    <div
      style={{
        display: "flex",
        flexDirection: stacked ? "column" : "row",
        height: summaryHeight(input),
        paddingLeft: 40,
        paddingRight: 40,
        gap: 24,
        width,
      }}
    >
      <div style={{ ...column, gap: 12 }}>
        <Ribbon player={input.player} width={stacked ? 820 : 620} size={44} />
        <div style={{ ...row, gap: 18 }}>
          <Rks value={input.rks} label={c.rks} height={56} />
          {input.rank !== null && <span style={{ fontSize: 32, color: DIM }}>#{input.rank}</span>}
          <div style={{ ...column, marginLeft: 12 }}>
            <span style={{ fontSize: 30, lineHeight: 1.2, whiteSpace: "nowrap" }}>
              {c[TITLES[input.kind]]}
            </span>
            {notes.length > 0 && (
              <span style={{ ...ellipsis, fontSize: 16, color: DIM }}>{notes.join(" · ")}</span>
            )}
          </div>
          <Challenge value={input.challenge} height={40} />
        </div>
      </div>
      <div style={{ ...column, gap: 8, flex: 1 }}>
        {input.stats && (
          <div style={{ ...row, gap: 8 }}>
            <Stat small label={c.cleared} value={input.stats.cleared} total={input.stats.total} />
            <Stat small label={c.fullCombo} value={input.stats.fc} total={input.stats.total} />
            <Stat small label={c.phi} value={input.stats.phi} total={input.stats.total} />
          </div>
        )}
        {input.analysis && (
          <div style={{ ...row, gap: 16 }}>
            <span style={{ fontSize: 22 }}>
              {c.spread} {input.analysis.mean.toFixed(2)} ± {input.analysis.sd.toFixed(2)}
            </span>
            <div style={{ display: "flex", alignItems: "flex-end", height: 36, gap: 3 }}>
              {input.analysis.bins.map((n, i) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: the bins never move
                  key={i}
                  style={{
                    width: 12,
                    height: Math.max(2, (n / Math.max(...input.analysis!.bins)) * 36),
                    background: input.theme.accent,
                  }}
                />
              ))}
            </div>
          </div>
        )}
        {input.skills && (input.skills.best.length > 0 || input.skills.worst.length > 0) && (
          <span style={{ fontSize: 20, color: DIM }}>
            {c.strengths}: {input.skills.best.join(", ") || "-"} · {c.weaknesses}:{" "}
            {input.skills.worst.join(", ") || "-"}
          </span>
        )}
      </div>
    </div>
  );
}

function Tile({
  input,
  row: shown,
  index,
  width,
}: {
  input: ListInput;
  row: Row;
  index: number;
  width: number;
}) {
  const { chart } = shown;
  const extra = extraOf(shown);
  const badge = badgeOf(input, shown);
  const phi = index < input.phi.length;
  const cut = 150; // the cover's width, cut to the tile's height
  const text = width - cut - 16 - 40;
  return (
    <Para
      fill={phi ? "rgba(40,34,8,.72)" : PANEL}
      edge={phi ? "#f5f25b" : undefined}
      style={{ width, height: 112 }}
    >
      <Slanted src={coverOf(chart.songId)} width={cut} height={112} />
      <div style={{ ...column, marginLeft: 16, gap: 6, width: text }}>
        <div style={{ ...row, gap: 8 }}>
          <span style={{ fontSize: 16, color: FAINT, flexShrink: 0 }}>{labelOf(input, index)}</span>
          <span style={{ ...ellipsis, fontSize: 20 }}>{chart.title}</span>
          {shown.declared && (
            <span style={{ fontSize: 15, color: FAINT, flexShrink: 0, marginLeft: "auto" }}>
              {WORDS.card.declared}
            </span>
          )}
        </div>
        <div style={{ ...row, gap: 10 }}>
          <Level level={chart.level} constant={chart.constant} />
          <span style={{ fontSize: 24 }}>{score7(chart.score)}</span>
          <RankGlyph score={chart.score} fc={chart.fc} style={{ fontSize: 24 }} />
          <span style={{ fontSize: 26, fontWeight: 300, marginLeft: "auto" }}>
            {chart.rks.toFixed(2)}
          </span>
        </div>
        <div style={{ ...row, gap: 10, fontSize: 15, color: DIM }}>
          <span style={{ flexShrink: 0 }}>{chart.accuracy.toFixed(2)}%</span>
          {extra && (
            <span style={{ color: input.theme.accent, flexShrink: 0, whiteSpace: "nowrap" }}>
              {extra}
            </span>
          )}
          {badge && (
            <span style={{ ...ellipsis, color: input.badge?.colour, marginLeft: "auto" }}>
              {badge}
            </span>
          )}
        </div>
      </div>
    </Para>
  );
}

const tableRow = { ...row, height: 38, paddingLeft: 40, paddingRight: 40 };

function TableHeader({ input }: { input: ListInput }) {
  const c = WORDS.card;
  const cell = { fontSize: 16, color: FAINT, flexShrink: 0 };
  return (
    <div style={{ ...tableRow, height: 30 }}>
      <span style={{ ...cell, width: 382 }} />
      <span style={{ ...cell, width: 110 }}>{c.constant}</span>
      <span style={{ ...cell, width: 110 }}>{c.score}</span>
      <span style={{ ...cell, width: 126 }}>{c.accuracy}</span>
      <span style={{ ...cell, width: 70 }}>{c.rks}</span>
      <span style={{ ...cell, width: 110 }}>{input.kind === "b30" ? c.push : ""}</span>
    </div>
  );
}

function TableRow({ input, row: shown, index }: { input: ListInput; row: Row; index: number }) {
  const { chart } = shown;
  const cell = { fontSize: 20, flexShrink: 0 };
  return (
    <div
      style={{
        ...tableRow,
        background: index % 2 ? "rgba(8,4,12,.35)" : PANEL,
      }}
    >
      <span style={{ ...cell, width: 52, color: FAINT }}>{labelOf(input, index)}</span>
      <div style={{ ...row, gap: 10, width: 330, flexShrink: 0 }}>
        <span style={{ ...ellipsis, fontSize: 20 }}>{chart.title}</span>
        {shown.declared && (
          <span style={{ fontSize: 15, color: FAINT, flexShrink: 0 }}>{WORDS.card.declared}</span>
        )}
      </div>
      <div style={{ display: "flex", width: 110 }}>
        <Level level={chart.level} constant={chart.constant} />
      </div>
      <span style={{ ...cell, width: 110 }}>{score7(chart.score)}</span>
      <span style={{ ...cell, width: 90 }}>{chart.accuracy.toFixed(2)}%</span>
      <RankGlyph score={chart.score} fc={chart.fc} style={{ ...cell, width: 36 }} />
      <span style={{ ...cell, width: 70 }}>{chart.rks.toFixed(2)}</span>
      <span style={{ ...cell, width: 110, whiteSpace: "nowrap", color: input.theme.accent }}>
        {extraOf(shown)}
      </span>
      <span style={{ ...ellipsis, fontSize: 18, flex: 1, color: input.badge?.colour }}>
        {badgeOf(input, shown)}
      </span>
    </div>
  );
}

export const LIST_FOOTER = 80;
export const renderListCard = drawn("renderListCard", (input: ListInput) => {
  const shown = [...input.phi, ...input.rows];
  const width = WIDTH[input.layout];
  const above = input.layout === "classic" ? 54 : 40;
  const rows = {
    classic: Math.ceil(shown.length / 3) * 136,
    table: 30 + shown.length * 38,
    portrait: shown.length * 124,
  }[input.layout];
  const height = 96 + above + summaryHeight(input) + rows + LIST_FOOTER;
  const c = WORDS.card;
  return render(
    <Themed theme={input.theme} seed={input.player.id} width={width} height={height}>
      <div style={{ height: above }} />
      <Summary input={input} width={width} />
      {input.layout === "table" ? (
        <div style={column}>
          <TableHeader input={input} />
          {shown.map((shownRow, i) => (
            <TableRow key={shownRow.chart.key} input={input} row={shownRow} index={i} />
          ))}
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: input.layout === "classic" ? 16 : 12,
            paddingLeft: 40,
          }}
        >
          {shown.map((shownRow, i) => (
            <Tile
              key={shownRow.chart.key}
              input={input}
              row={shownRow}
              index={i}
              width={input.layout === "classic" ? 500 : 820}
            />
          ))}
        </div>
      )}
      {!shown.length && (
        <span style={{ marginLeft: 40, fontSize: 26, color: DIM }}>{c.fewPlays}</span>
      )}
    </Themed>,
    { width, height },
  );
});

import { cx, Empty, Input, LongTable, Search } from "judgeline";
import { useState } from "react";
import { catalogSong, compareText, searchFold } from "../catalog";
import { useFormat, useT } from "../i18n";
import { calculateRanking, chartRks, projectAccuracy } from "../metrics";
import { LEVELS } from "../modules";
import type { Records } from "../save-context";
import {
  Difficulty,
  DifficultyFilter,
  EMPTY,
  PhiSlot,
  Rank,
  Scroll,
  Section,
  Select,
  score7,
  TableHead,
} from "./primitives";
import { SongName, songTarget, TALL } from "./song-table";

function rowsFor(records: Records) {
  return records.songs.flatMap((song) =>
    song.levels.flatMap((record, levelIndex) => {
      if (!record) return [];
      const metadata = catalogSong(song.songId);
      const constant = metadata?.constants[levelIndex];
      return [
        {
          songId: song.songId,
          title: metadata?.title ?? song.songId,
          artist: metadata?.artist ?? "unknown",
          romanized: metadata?.romanized ?? [],
          levelIndex,
          score: record.score,
          accuracy: record.accuracy,
          fc: Boolean((song.fc >> levelIndex) & 1),
          constant,
          rks: constant == null ? undefined : chartRks(record.accuracy, constant),
        },
      ];
    }),
  );
}

export function ChartTable({ records }: { records: Records }) {
  const t = useT();
  const format = useFormat();
  const [search, setSearch] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [sort, setSort] = useState("rks");
  const [status, setStatus] = useState("");
  const ranking = calculateRanking(records);
  const inBest = new Set(ranking.best.map((record) => record.key));
  const phiSlot = new Map(ranking.phi.map((record, index) => [record.key, index]));
  const unfiltered = sort === "rks" && !search.trim() && difficulty === "" && status === "";
  const all = rowsFor(records);
  const query = searchFold(search);
  const rows = all.filter(
    (row) =>
      (!query || searchFold(row.title, row.artist, row.songId, ...row.romanized).includes(query)) &&
      (difficulty === "" || row.levelIndex === Number(difficulty)) &&
      (status === "" ||
        (status === "no-fc" && !row.fc) ||
        (status === "fc" && row.fc && row.accuracy < 100) ||
        (status === "phi" && row.accuracy >= 100)),
  );
  // RKS gain if this chart were All Perfect, only computed while sorting by it. made from every row, not the filtered
  // ones, so React Compiler keeps it while the search is typed
  const gain = new Map(
    sort === "gain"
      ? all.map((row) => {
          const key = `${row.songId}:${LEVELS[row.levelIndex]}`;
          const known = row.constant != null && row.accuracy < 100;
          return [
            key,
            known ? projectAccuracy(ranking, key, 100).rankingScore - ranking.rankingScore : 0,
          ];
        })
      : [],
  );
  const value = (row: (typeof rows)[number]) =>
    sort === "gain"
      ? gain.get(`${row.songId}:${LEVELS[row.levelIndex]}`)
      : row[sort as "accuracy" | "score" | "rks" | "constant"];
  rows.sort(
    sort === "title"
      ? (a, b) => compareText(a.title, b.title) || a.levelIndex - b.levelIndex
      : (a, b) => Number(value(b) ?? -1) - Number(value(a) ?? -1) || compareText(a.title, b.title),
  );
  return (
    <Section
      id="charts"
      aria-label={t.records.title}
      title={t.records.title}
      note={(all.length === 1 ? t.records.countOne : t.records.countMany)(all.length)}
    >
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-3">
        <Input
          className="sm:w-72"
          type="search"
          placeholder={t.records.searchPlaceholder}
          aria-label={t.records.searchLabel}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <DifficultyFilter value={difficulty} onChange={setDifficulty} />
        <Select
          look="box"
          className="*:last:w-44"
          label={t.records.status}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">{t.records.any}</option>
          <option value="no-fc">{t.records.notFc}</option>
          <option value="fc">{t.records.fcNotPhi}</option>
          <option value="phi">{t.records.phi}</option>
        </Select>
        <Select
          look="box"
          className="*:last:w-44"
          label={t.records.sortBy}
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="title">{t.records.sortTitle}</option>
          <option value="accuracy">{t.records.sortAccuracy}</option>
          <option value="score">{t.records.sortScore}</option>
          <option value="rks">RKS</option>
          <option value="constant">{t.records.sortConstant}</option>
          <option value="gain">{t.records.sortGain}</option>
        </Select>
      </div>
      {rows.length === 0 ? (
        <Empty>
          <Search />
          {t.records.empty}
        </Empty>
      ) : (
        <Scroll aria-label={t.records.scrollRegion} className={TALL}>
          <LongTable className="whitespace-nowrap min-w-190">
            <caption className="sr-only">
              {t.records.caption(format.number(rows.length), format.number(all.length))}
            </caption>
            <TableHead
              names={[
                "#",
                t.records.colSong,
                t.records.colDiff,
                t.records.colConst,
                t.records.colScore,
                t.records.colAcc,
                t.records.colRank,
                "RKS",
              ]}
            />
            <tbody>
              {rows.map((record, index) => {
                const key = `${record.songId}:${LEVELS[record.levelIndex]}`;
                return (
                  <tr
                    key={key}
                    className={cx(
                      unfiltered &&
                        index === ranking.best.length &&
                        "*:[td]:border-white/55 *:[td]:border-t *:[td]:border-dashed",
                    )}
                  >
                    <td className={cx("text-sm", !inBest.has(key) && "text-dim")}>{index + 1}</td>
                    <td>
                      <SongName
                        target={songTarget({ id: record.songId })}
                        title={record.title}
                        artist={record.artist}
                        hint={t.common.viewChart}
                      />
                    </td>
                    <td>
                      <Difficulty level={LEVELS[record.levelIndex]!} />
                    </td>
                    <td>{record.constant?.toFixed(1) ?? "?"}</td>
                    <td className="tracking-wider">{score7(record.score)}</td>
                    <td>{record.accuracy.toFixed(2)}%</td>
                    <td className="text-xl">
                      <Rank score={record.score} fc={record.fc} />
                      {phiSlot.has(key) && <PhiSlot index={phiSlot.get(key)!} />}
                    </td>
                    <td className="text-lg">
                      {record.rks?.toFixed(4) ?? EMPTY}
                      {sort === "gain" && (
                        <span className="block text-glow text-sm" title={t.records.gainTitle}>
                          +{(gain.get(key) ?? 0).toFixed(4)}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </LongTable>
        </Scroll>
      )}
    </Section>
  );
}

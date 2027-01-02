import { useState } from "react";
import { Table, TableCell, TableHeader, TableRow, TableSort } from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about =
  "A table whose rows go down the slant, for a few of them. Long table is the one for more.";

export const controls = { composer: true } as const;

export function Sandbox({ composer }: Values<typeof controls>) {
  const [down, setDown] = useState(true);
  const songs = [...SONGS].sort((a, b) => (down ? b.level - a.level : a.level - b.level));
  return (
    <div className="overflow-x-auto px-6">
      <Table>
        <thead>
          <TableRow>
            <TableHeader>Song</TableHeader>
            {composer && <TableHeader>Composer</TableHeader>}
            <TableHeader sort={down ? "descending" : "ascending"} className="text-end">
              <TableSort onClick={() => setDown(!down)}>Level</TableSort>
            </TableHeader>
          </TableRow>
        </thead>
        <tbody>
          {songs.map((song) => (
            <TableRow key={song.name}>
              <TableCell>{song.name}</TableCell>
              {composer && <TableCell>{song.composer}</TableCell>}
              <TableCell className="text-end">{song.level}</TableCell>
            </TableRow>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

export function SortedByAnyColumn() {
  const [by, setBy] = useState("name");
  const [down, setDown] = useState(false);
  const sort = (column: string) => {
    setDown(column === by && !down);
    setBy(column);
  };
  const sortOf = (column: string) => (column !== by ? "none" : down ? "descending" : "ascending");
  const songs = [...SONGS].sort((a, b) =>
    by === "name" ? a.name.localeCompare(b.name) : a.level - b.level,
  );
  return (
    <div className="overflow-x-auto px-6">
      <Table>
        <thead>
          <TableRow>
            <TableHeader sort={sortOf("name")}>
              <TableSort onClick={() => sort("name")}>Song</TableSort>
            </TableHeader>
            <TableHeader sort={sortOf("level")} className="text-end">
              <TableSort onClick={() => sort("level")}>Level</TableSort>
            </TableHeader>
          </TableRow>
        </thead>
        <tbody>
          {(down ? songs.reverse() : songs).map((song) => (
            <TableRow key={song.name}>
              <TableCell>{song.name}</TableCell>
              <TableCell className="text-end">{song.level}</TableCell>
            </TableRow>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

export function OneRowStandingOut() {
  return (
    <div className="overflow-x-auto px-6">
      <Table>
        <thead>
          <TableRow>
            <TableHeader className="w-20">Rank</TableHeader>
            <TableHeader>Player</TableHeader>
            <TableHeader className="text-end">Score</TableHeader>
          </TableRow>
        </thead>
        <tbody>
          {["Umbrella", "ggmolly", "srxomoiden"].map((player, index) => (
            <TableRow key={player} className={player === "ggmolly" ? "*:[td]:bg-white/18" : ""}>
              <TableCell className="text-dim">{index + 1}</TableCell>
              <TableCell>{player}</TableCell>
              <TableCell className="text-end">{1_000_000 - index * 4_321}</TableCell>
            </TableRow>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

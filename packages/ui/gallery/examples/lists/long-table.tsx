import { useState } from "react";
import { LongTable, Plate, ScrollArea, TableHeader, TableSort } from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about =
  "A table of any number of rows, which stay upright. Its rows and its cells are plain ones, to keep the page light.";

export const controls = { rows: { min: 5, max: 500, step: 5, value: 100 } } as const;

export function Sandbox({ rows }: Values<typeof controls>) {
  return (
    <ScrollArea aria-label="Plays" className="h-72">
      <LongTable>
        <thead>
          <tr>
            <TableHeader className="w-20">Rank</TableHeader>
            <TableHeader>Song</TableHeader>
            <TableHeader>Score</TableHeader>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, index) => (
            <tr key={index}>
              <td className="text-dim">{index + 1}</td>
              <td>{SONGS[index % SONGS.length]?.name}</td>
              <td>{1_000_000 - index * 432}</td>
            </tr>
          ))}
        </tbody>
      </LongTable>
    </ScrollArea>
  );
}

export function Sorted() {
  const [down, setDown] = useState(true);
  const songs = [...SONGS].sort((a, b) => (down ? b.level - a.level : a.level - b.level));
  return (
    <LongTable>
      <thead>
        <tr>
          <TableHeader>Song</TableHeader>
          <TableHeader sort={down ? "descending" : "ascending"} className="text-end">
            <TableSort onClick={() => setDown(!down)}>Level</TableSort>
          </TableHeader>
        </tr>
      </thead>
      <tbody>
        {songs.map((song) => (
          <tr key={song.name}>
            <td>{song.name}</td>
            <td className="text-end">{song.level}</td>
          </tr>
        ))}
      </tbody>
    </LongTable>
  );
}

export function InGroups() {
  const groups = [
    { name: "Under 15", songs: SONGS.filter((song) => song.level < 15) },
    { name: "15 and up", songs: SONGS.filter((song) => song.level >= 15) },
  ];
  return (
    <ScrollArea aria-label="Songs by level">
      <LongTable className="whitespace-nowrap">
        <thead>
          <tr>
            <TableHeader>Song</TableHeader>
            <TableHeader>Composer</TableHeader>
            <TableHeader>Level</TableHeader>
          </tr>
        </thead>
        {groups.map(({ name, songs }) => (
          <tbody key={name}>
            <tr>
              <TableHeader scope="rowgroup" colSpan={3} className="pt-4 text-base text-white">
                {name}
              </TableHeader>
            </tr>
            {songs.map((song) => (
              <tr key={song.name}>
                <td>{song.name}</td>
                <td className="text-dim">{song.composer}</td>
                <td>
                  <Plate className="plate-in">{song.level}</Plate>
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </LongTable>
    </ScrollArea>
  );
}

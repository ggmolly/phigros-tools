import { useState } from "react";
import { Table, TableCell, TableHeader, TableRow, TableSort } from "../../src";
import { SONGS } from "../songs";

export default function TableCase() {
  const [down, setDown] = useState(true);
  const songs = [...SONGS].sort((a, b) => (down ? b[3] - a[3] : a[3] - b[3]));
  return (
    <div className="px-6">
      <Table>
        <thead>
          <TableRow>
            <TableHeader className="w-12">
              <span className="sr-only">Rank</span>
            </TableHeader>
            <TableHeader>Song</TableHeader>
            <TableHeader>Composer</TableHeader>
            <TableHeader sort={down ? "descending" : "ascending"} className="text-end">
              <TableSort onClick={() => setDown(!down)}>Level</TableSort>
            </TableHeader>
          </TableRow>
        </thead>
        <tbody>
          {songs.map(([name, composer, id, level], index) => (
            <TableRow key={id}>
              <TableCell className="text-end text-dim">{index + 1}</TableCell>
              <TableCell>{name}</TableCell>
              <TableCell>{composer}</TableCell>
              <TableCell className="text-end">{level}</TableCell>
            </TableRow>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

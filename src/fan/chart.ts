import { strFromU8 } from "fflate";
import type { RawChart } from "../player/chart";
import { parse } from "./pec";
import { convert, type RpeChart } from "./rpe";

// a community chart file as the game plays it, the same as the game's mods/fancharts/library.lua

/** the json as the game reads it: Lua's integers have no -0, which JSON.parse gives for one written "-0" */
const json = (text: string) =>
  JSON.parse(text, (_, value, context?: { source: string }) =>
    Object.is(value, -0) && !/[.eE]/.test(context?.source ?? ".") ? 0 : value,
  );

/**
 * a chart file (Re:PhiEdit json, official json or PEC text) as an official chart with its extras. `pec` says the
 * file is one when the source does, else the content tells as Phira does. `between` runs between lines
 */
export function official(bytes: Uint8Array, pec?: boolean, between?: () => void): RawChart {
  const text = strFromU8(
    bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes,
  );
  if (pec ?? !text.startsWith("{")) return convert(parse(text), between);
  return text.includes('"META"')
    ? convert(json(text) as RpeChart, between)
    : (json(text) as RawChart);
}

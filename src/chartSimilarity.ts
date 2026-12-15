import { useEffect, useState } from "react";
import { canonicalSongId, catalogRevision, catalogSongs } from "./catalog";
import { gameFile } from "./game";
import type { SimilarityFn } from "./metrics";
import { LEVELS } from "./modules";

// the value of a "song:level" key, whatever the song's id was called in older versions
export function byKey<T>(rows: Map<string, T>, key: string) {
  const split = key.lastIndexOf(":");
  return rows.get(`${canonicalSongId(key.slice(0, split))}${key.slice(split)}`);
}

// "PHSM", u8 version, u8 dims, u16 LE chart count, u8 revision length, the catalog revision, then an int8 vector
// per chart in catalog order (songs × LEVELS, skipping charts with no constant)

export function parseSimilarity(bytes: Uint8Array): SimilarityFn | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (new TextDecoder().decode(bytes.subarray(0, 4)) !== "PHSM" || bytes[4] !== 1) return undefined;
  const dims = bytes[5]!;
  const count = view.getUint16(6, true);
  const revisionEnd = 9 + bytes[8]!;
  if (new TextDecoder().decode(bytes.subarray(9, revisionEnd)) !== catalogRevision)
    return undefined;
  const keys = catalogSongs.flatMap((song) =>
    LEVELS.flatMap((level, index) =>
      song.constants[index] == null || song.unranked ? [] : `${song.id}:${level}`,
    ),
  );
  if (keys.length !== count || bytes.length !== revisionEnd + count * dims) return undefined;
  const raw = new Int8Array(bytes.buffer, bytes.byteOffset + revisionEnd, count * dims);
  const vectors = new Float32Array(count * dims);
  for (let row = 0; row < count; row++) {
    let norm = 0;
    for (let d = 0; d < dims; d++) norm += raw[row * dims + d]! ** 2;
    norm = Math.sqrt(norm) || 1;
    for (let d = 0; d < dims; d++) vectors[row * dims + d] = raw[row * dims + d]! / norm;
  }
  const rows = new Map(keys.map((key, row) => [key, row]));
  return (a, b) => {
    const [rowA, rowB] = [byKey(rows, a), byKey(rows, b)];
    if (rowA === undefined || rowB === undefined) return undefined;
    let dot = 0;
    for (let d = 0; d < dims; d++) dot += vectors[rowA * dims + d]! * vectors[rowB * dims + d]!;
    return dot;
  };
}

let loading: Promise<SimilarityFn | undefined> | undefined;
function loadSimilarity() {
  loading ??= fetch(gameFile("/chart-similarity.bin"))
    .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(response.status)))
    .then((buffer) => parseSimilarity(new Uint8Array(buffer)))
    // predictions fall back to the chart constant alone, and a later mount tries again
    .catch(() => {
      loading = undefined;
      return undefined;
    });
  return loading;
}

export function useChartSimilarity(): SimilarityFn | undefined {
  const [similarity, setSimilarity] = useState<{ fn?: SimilarityFn }>({});
  useEffect(() => {
    let live = true;
    void loadSimilarity().then((fn) => live && setSimilarity({ fn }));
    return () => {
      live = false;
    };
  }, []);
  return similarity.fn;
}

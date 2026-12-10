import { strFromU8, unzipSync } from "fflate";

// a Phira chart package (.pez): a zip of a manifest, a chart, its song, its picture and what its lines show

/** what info.yml says, the keys read here */
export type Manifest = {
  chart: string;
  music: string;
  illustration: string;
  name: string;
  level: string;
  composer: string;
  charter: string;
  illustrator: string;
  difficulty?: number;
  offset?: number;
  previewStart?: number;
  previewEnd?: number;
  aspectRatio?: number | string;
  backgroundDim?: number | string;
};

// the keys of info.txt, which Phira reads in `Key: value` lines
const TXT: Record<string, string> = {
  Name: "name",
  Music: "music",
  Song: "music",
  Chart: "chart",
  Image: "illustration",
  Picture: "illustration",
  Level: "level",
  Illustrator: "illustrator",
  Artist: "composer",
  Composer: "composer",
  Musician: "composer",
  Charter: "charter",
  Designer: "charter",
  AspectRatio: "aspectRatio",
  BackgroundDim: "backgroundDim",
};

/** the files of a .pez named in `names`, none larger than `limit` bytes once unpacked */
export const files = (pez: Uint8Array, names: string[], limit: number) =>
  unzipSync(pez, { filter: (file) => names.includes(file.name) && file.originalSize <= limit });

/** the paths a .pez holds, read without unpacking any */
export function paths(pez: Uint8Array) {
  const out = new Set<string>();
  unzipSync(pez, {
    filter: (file) => {
      out.add(file.name);
      return false;
    },
  });
  return out;
}

/** a .pez's manifest: info.yml (yaml, at times a json object, which yaml reads too), else info.txt */
export function manifest(pez: Uint8Array): Manifest {
  const { "info.yml": yml, "info.txt": txt } = files(pez, ["info.yml", "info.txt"], 1 << 20);
  if (yml) return Bun.YAML.parse(strFromU8(yml)) as Manifest;
  if (!txt) throw new Error("its .pez has no info.yml");
  const info: Manifest = {
    name: "",
    music: "",
    chart: "",
    illustration: "",
    level: "",
    illustrator: "",
    composer: "",
    charter: "",
  };
  for (const line of strFromU8(txt).split(/[\r\n]+/)) {
    const at = line.indexOf(": ");
    const key = at < 0 ? undefined : TXT[line.slice(0, at).trim()];
    if (key) Object.assign(info, { [key]: line.slice(at + 2) });
  }
  return info;
}

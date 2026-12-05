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
};

/** the files of a .pez named in `names`, none larger than `limit` bytes once unpacked */
export const files = (pez: Uint8Array, names: string[], limit: number) =>
  unzipSync(pez, { filter: (file) => names.includes(file.name) && file.originalSize <= limit });

/** a .pez's manifest: info.yml (yaml, at times a json object, which yaml reads too), else info.txt */
export function manifest(pez: Uint8Array): Manifest {
  const { "info.yml": yml, "info.txt": txt } = files(pez, ["info.yml", "info.txt"], 1 << 20);
  if (yml) return Bun.YAML.parse(strFromU8(yml)) as Manifest;
  if (!txt) throw new Error("This .pez has no info.yml");
  // the older info.txt: one `Key: value` a line, a thing under any of a few keys
  const text = strFromU8(txt);
  const any = (...keys: string[]) =>
    text.match(new RegExp(`^(?:${keys.join("|")}): (.*?)\\r?$`, "m"))?.[1] ?? "";
  return {
    name: any("Name"),
    music: any("Music", "Song"),
    chart: any("Chart"),
    illustration: any("Image", "Picture"),
    level: any("Level"),
    illustrator: any("Illustrator"),
    composer: any("Artist", "Composer", "Musician"),
    charter: any("Charter", "Designer"),
  };
}

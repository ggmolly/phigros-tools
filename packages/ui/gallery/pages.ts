import * as kit from "../src";
import { type Controls, startOf } from "./controls";

const modules = import.meta.glob<{ about: string; controls: Controls }>("./examples/*/*.tsx", {
  eager: true,
});
const sources = import.meta.glob<string>("./examples/*/*.tsx", {
  eager: true,
  query: "?raw",
  import: "default",
});

export const GROUPS =
  "buttons inputs surfaces lists settings navigation display overlays text".split(" ");

// "WithIcon" and "with-icon" as "With icon"
export const title = (name: string) => {
  const words = name
    .replace(/\B[A-Z]/g, " $&")
    .replaceAll("-", " ")
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export type Example = { name: string; code: string };

// each exported function of a file is an example, without the types of its props
const examplesOf = (source: string): Example[] =>
  [...source.matchAll(/^export (function (\w+)[\s\S]*?\n\})$/gm)].map(
    ([, code = "", name = ""]) => ({
      name: title(name),
      code: code.replace(": Values<typeof controls>", ""),
    }),
  );

export const pages = Object.entries(modules)
  .map(([path, { about, controls }]) => {
    const [group = "", file = ""] = path.replace(/^\.\/examples\/|\.tsx$/g, "").split("/");
    return {
      id: file,
      group,
      title: title(file),
      about,
      controls,
      examples: examplesOf(sources[path] ?? ""),
    };
  })
  .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group));

export type PageData = (typeof pages)[number];

export const uses = (code: string, name: string) => new RegExp(`\\b${name}\\b`).test(code);

// a word of a text isn't the icon of that name
const withoutTexts = (code: string) => code.replace(/"[^"\n]*"|`[^`]*`|(?<!=)>[^<{]*(?=[<{])/g, "");

const TYPES = ["Color"]; // what examples use of the kit that's gone once it runs

/** The line that brings in what code uses of the kit. */
export function importsOf(code: string) {
  const used = Object.keys(kit).filter(
    // `{ name, Icon }) =>` is the example's own
    (name) => uses(withoutTexts(code), name) && !code.includes(`${name} })`),
  );
  const types = TYPES.filter((name) => code.includes(`<${name}>`)).map((name) => `type ${name}`);
  const hooks = ["useState", "useId", "useEffect"].filter((name) => code.includes(name));
  return [
    hooks.length && `import { ${hooks.join(", ")} } from "react";`,
    `import { ${[...used, ...types].join(", ")} } from "judgeline";`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** A sandbox's code with what its controls start at, so that it runs by itself. */
export const withDefaults = (code: string, controls: Controls) =>
  Object.entries(startOf(controls)).reduce(
    (filled, [name, value]) =>
      filled.replace(
        new RegExp(`(\\(\\{[^}]*?\\b${name})(?=[, ])`),
        (start) => `${start} = ${JSON.stringify(value)}`,
      ),
    code,
  );

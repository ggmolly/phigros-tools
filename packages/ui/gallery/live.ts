import * as React from "react";
import { transform } from "sucrase";
import { compile } from "tailwindcss";
import theme from "tailwindcss/theme.css?raw";
import utilities from "tailwindcss/utilities.css?raw";
import * as kit from "../src";
import style from "../src/style.css?raw";
import * as data from "./data";

const scope = new Map(Object.entries({ React, ...React, ...kit, ...data }));
scope.delete("default"); // no name a function can take

/** The component that code declares, which finds React, the kit and data.ts without importing them. */
export function run(code: string): React.ComponentType<Record<string, unknown>> {
  const name = /function (\w+)/.exec(code)?.[1];
  if (!name) throw new Error("There's no function to show");
  const js = transform(code, { transforms: ["jsx", "typescript"], production: true }).code;
  return new Function(...scope.keys(), `"use strict";${js}\nreturn ${name};`)(...scope.values());
}

const wordsOf = (code: string) => code.split(/[\s"'`]+/);

// classes typed in an editor aren't in the styles Vite made: Tailwind runs in the page for those
const sheet = document.createElement("style");
const tailwind = compile(
  `@layer theme, base, components, utilities;
  @layer theme { ${theme} }
  @layer utilities { ${utilities} }
  ${style}`,
);

export async function styleOf(code: string, original: string) {
  const known = new Set(wordsOf(original));
  const typed = wordsOf(code).filter((word) => !known.has(word));
  if (!typed.length) return;
  sheet.textContent = (await tailwind).build(typed);
  document.head.append(sheet);
}

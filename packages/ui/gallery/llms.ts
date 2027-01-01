import readme from "../README.md?raw";
import * as data from "./data";
import { GROUPS, importsOf, type PageData, pages, title, uses, withDefaults } from "./pages";

const use = /## Use\n\n([\s\S]*?)\n\n## /.exec(readme)?.[1] ?? "";

// a statement of a .d.ts with the comment above it, without what says nothing of the props
const statementsOf = (types: string) =>
  types
    .replace(/: import\("react"\)\.JSX\.Element|\bdeclare /g, "")
    .split(/\n(?=\/\*\*|(?<!\*\/\n)(?:export|type|const|interface|function) )/)
    .map((text) => ({
      name: /^(?:export )?(?:function|const|type|interface) (\w+)/m.exec(text)?.[1] ?? "",
      text: text.trim(),
    }))
    .filter(({ name }) => name);

const fence = (code: string) => `\`\`\`tsx\n${code}\n\`\`\``;

/** The files language models read, by their names, from the .d.ts of each module of the kit. */
export function filesOf(modules: string[]): Record<string, string> {
  const all = modules.flatMap(statementsOf);
  const isIcon = (text: string) => /^export const \w+: \(props/.test(text);
  const isType = (text: string) => /^(export )?(type|interface|const) /m.test(text);
  // what an example brings in, then the types those are made of. the icons all take the same props
  const typesOf = (imports: string) => {
    const found = new Set(all.filter(({ name, text }) => uses(imports, name) && !isIcon(text)));
    for (const { text } of found)
      for (const each of all) if (isType(each.text) && uses(text, each.name)) found.add(each);
    return all.filter((each) => found.has(each)).map(({ text }) => text);
  };
  const examplesOf = ({ examples, controls }: PageData, heading: string) =>
    examples
      .map(({ name, code }, index) => {
        const whole = index ? code : withDefaults(code, controls);
        return `${heading} ${name}\n\n${fence(`${importsOf(code)}\n\n${whole}`)}`;
      })
      .join("\n\n");
  const markdownOf = (page: PageData) => {
    const code = page.examples.map((example) => example.code).join("\n");
    const samples = Object.keys(data).filter((name) => uses(code, name));
    return [
      `# ${page.title}`,
      page.about,
      `## Props\n\n${fence(typesOf(importsOf(code)).join("\n\n"))}`,
      `## Examples`,
      samples.length &&
        `${samples.map((name) => `\`${name}\``).join(", ")}: sample data of this page, not of the kit.`,
      examplesOf(page, "###"),
    ]
      .filter(Boolean)
      .join("\n\n");
  };
  const head = `# Judgeline\n\n> The React components of phigros.tools, in the look of the game Phigros: \`judgeline\`, for React 19 and Tailwind 4.\n\n${use}`;
  const api = all.map(({ text }) => text).join("\n\n");
  const lists = GROUPS.map((group) => {
    const links = pages.filter((page) => page.group === group);
    return `## ${title(group)}\n\n${links.map((page) => `- [${page.title}](${page.id}.md): ${page.about}`).join("\n")}`;
  });
  const files = {
    "llms.txt": [
      head,
      ...lists,
      "## Reference\n\n- [Props of every part](api.md): the types of the whole kit",
      "## Optional\n\n- [Everything in one file](llms-full.txt): the props and the examples of every component",
    ].join("\n\n"),
    "llms-full.txt": [
      head,
      ...pages.map((page) => `## ${page.title}\n\n${page.about}\n\n${examplesOf(page, "###")}`),
      `## Props of every part\n\n${fence(api)}`,
    ].join("\n\n"),
    "api.md": `# Props of every part\n\n${fence(api)}`,
    ...Object.fromEntries(pages.map((page) => [`${page.id}.md`, markdownOf(page)])),
  };
  return Object.fromEntries(Object.entries(files).map(([name, text]) => [name, `${text}\n`]));
}

const escaped = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

/** What a reader without scripts finds in the page. */
export const noscript = `<h1>Judgeline</h1><ul>${pages
  .map((page) => `<li><a href="/${page.id}.md">${page.title}</a>: ${escaped(page.about)}</li>`)
  .join("")}</ul>`;

/** The pictures the examples show. */
export const pictures = [data.AVATAR, ...data.SONGS.map((song) => song.cover)];

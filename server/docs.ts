import type { Doc, Docs } from "../src/docs";
import built from "../src/docs.json";
import type { Block, Span } from "../src/mods";
import { DOCS, DOCS_ABOUT, DOCS_NAME } from "../src/seo";

// the docs (scripts/build-docs.ts): their groups and names apart from their pages
export const { pages, ...docs } = built as Docs & { pages: Record<string, Doc> };

// a link to a page of the docs goes to its Markdown
const linkOf = (link: string) => {
  const [url, hash] = link.split("#");
  const isPage = url!.startsWith(`${DOCS}/`) && Object.hasOwn(pages, url!.slice(DOCS.length + 1));
  return isPage ? `${url}.md${hash ? `#${hash}` : ""}` : link;
};

type Link = (link: string) => string;
const inline = (spans: Span[], to: Link = linkOf) =>
  spans
    .map(({ text, code, bold, italic, link }) => {
      let out = code ? `\`${text}\`` : text;
      if (italic) out = `*${out}*`;
      if (bold) out = `**${out}**`;
      return link ? `[${out}](${to(link)})` : out;
    })
    .join("");

function blockOf(block: Block, to?: Link): string {
  switch (block.kind) {
    case "heading":
      return `${"#".repeat(block.level)} ${inline(block.spans, to)}`;
    case "text":
      return inline(block.spans, to);
    case "quote":
      return `> ${inline(block.spans, to)}`;
    case "item":
      return `${"  ".repeat(block.depth)}${block.mark === "•" ? "-" : block.mark} ${inline(block.spans, to)}`;
    case "code":
      return `\`\`\`${block.lang ?? ""}\n${block.text}\n\`\`\``;
    case "rule":
      return "---";
    case "table": {
      const [header, ...rows] = block.rows.map((row) =>
        row.map((cell) => inline(cell).replaceAll("|", "\\|")),
      );
      return [header!, header!.map(() => "---"), ...rows]
        .map((cells) => `| ${cells.join(" | ")} |`)
        .join("\n");
    }
    case "media":
      return `![](${block.src})`;
  }
}

const markdownOf = ({ title, blocks }: Doc) =>
  blocks.reduce((text, block, index) => {
    const inList = block.kind === "item" && blocks[index - 1]?.kind === "item";
    return `${text}${inList ? "\n" : "\n\n"}${blockOf(block)}`;
  }, `# ${title}`);

const SECTION = 1000; // characters an embed shows of a section, whose last block is whole

// Discord's Markdown has no tables and takes links as they are
function shownOf(block: Block) {
  const same: Link = (link) => link;
  if (block.kind !== "table") return blockOf(block, same);
  const rows = block.rows.slice(1).map((row) => row.map((cell) => inline(cell, same)));
  return rows.map((cells) => `- ${cells.filter(Boolean).join(": ")}`).join("\n");
}

/** how a section of a page starts, for an embed */
export function sectionOf({ page, name }: Docs["symbols"][number]) {
  const { blocks } = pages[page]!;
  const start = blocks.findIndex(
    (block) => block.kind === "heading" && block.spans[0]!.text === name,
  );
  const rest = blocks.slice(start + 1);
  const end = rest.findIndex((block) => block.kind === "heading");
  const texts: string[] = [];
  for (const block of rest.slice(0, end < 0 ? undefined : end)) {
    if (texts.join("\n").length > SECTION) break;
    texts.push(shownOf(block));
  }
  return texts.join("\n");
}

// a part of the API is told by the names it has, which say more than its first line
const aboutOf = ({ slug, summary }: Docs["groups"][number]["pages"][number]) =>
  docs.symbols
    .filter(({ page }) => page === slug)
    .map(({ name }) => `\`${name}\``)
    .join(", ") || summary;

const head = `# ${DOCS_NAME}\n\n> ${DOCS_ABOUT}`;

/** What language models read at the root of docs.phigros.tools (llmstxt.org), by name. */
export const markdown = new Map(
  Object.entries({
    "llms.txt": [
      head,
      ...docs.groups.map(
        (group) =>
          `## ${group.title}\n\n${group.pages
            .map((page) => `- [${page.title}](${DOCS}/${page.slug}.md): ${aboutOf(page)}`)
            .join("\n")}`,
      ),
      `## Optional\n\n- [Everything in one file](${DOCS}/llms-full.txt): every page above`,
    ].join("\n\n"),
    "llms-full.txt": [
      head,
      ...docs.groups.flatMap((group) => group.pages.map(({ slug }) => markdownOf(pages[slug]!))),
    ].join("\n\n"),
    ...Object.fromEntries(
      Object.entries(pages).map(([path, page]) => [`${path}.md`, markdownOf(page)]),
    ),
  }).map(([name, text]) => [name, `${text}\n`]),
);

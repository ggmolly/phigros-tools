/** The design the kit takes for a component. */
export type Verdict = "lua" | "react";

export type Judged = { name: string; verdict: Verdict; react: boolean };

const RULES = `## The kit

Make each one in \`packages/ui/src/\`, export it from \`packages/ui/src/index.ts\`, and have its case render it from there.
Leave the pages of the site as they are, and never change Phigros++: its Lua stays as it is. An element has one design in the
whole kit, so use the parts it already has before making one.

Styles:
- Tailwind 4 is mandatory: utilities in the markup, and the colors and the slant of \`packages/ui/src/style.css\`. Add a token
  there when several components share a value. No other stylesheet, no \`style\` for what a utility does.
- It has to look right to a person, not to a pixel diff. Readable code matters more than the last few percent of match:
  round sizes to Tailwind's scale, and write no absurd rule or magic number to gain a pixel.

API:
- Very flexible and made of child elements: views are composed from small parts given as \`children\`
  (\`<Dialog><DialogTitle>…</DialogTitle><DialogActions>…</DialogActions></Dialog>\`), not described by a pile of props,
  flags or a config object.
- A part takes every prop of the element it renders (\`ComponentProps<"button">\`), \`ref\` and \`className\` included. What a
  \`className\` may replace is a \`base:\` class.
- Strictly typed: no \`any\`, no cast, generics for the values picked, unions for the variants, and states that can't exist
  don't compile.
- Small and clean: what two components share is a part of its own.

Translations:
- No text of its own, visible or for screen readers: each one comes from \`children\` or a required prop, never an English
  default. The kit knows nothing of the site's messages.
- Nothing breaks with a text twice as long or in another script: no fixed width around text, no sentence made of pieces,
  \`Intl\` for numbers and dates, and logical utilities (\`ms-\`, \`pe-\`, \`text-start\`).

Accessibility (WCAG 2.2 AA):
- The native element first (\`button\`, \`dialog\`, \`input\`, \`fieldset\`), ARIA only for what HTML lacks, as the WAI-ARIA
  Authoring Practices say.
- All of it works with a keyboard, with a visible focus, and focus goes back where it was when something closes.
- Every control has a name, a state is never told by color alone, and a change of content is announced.
- Targets of 24px at least, enough contrast, and \`motion-reduce:\` for what moves.`;

const url = (name: string) => `${location.origin}/?case=${name}`;

const line = ({ name, react }: Judged) =>
  `- ${name}: \`${name}.lua\`, ${react ? `\`${name}.tsx\`` : `no React side yet, add \`${name}.tsx\``}, ${url(name)}`;

/** What an agent is told to do for these verdicts. */
export function promptOf(judged: Judged[]) {
  const section = (verdict: Verdict, title: string) => {
    const lines = judged.filter((one) => one.verdict === verdict).map(line);
    return lines.length ? [`## ${title}\n\n${lines.join("\n")}`] : [];
  };
  return [
    `Phigros++ (Lua, in the game) and phigros.tools (React) draw the same components. I compared both and picked, for each one
below, the design judgeline takes. Don't change the components that aren't listed.

Paths are from \`web/\`. A component's two sides are in \`packages/ui/compare/cases/\`, and \`packages/ui/README.md\` says how the
page that shows them works. Look at a component there before changing it, its Lua side can be used as in the game.`,
    RULES,
    ...section("lua", "Make these look and behave like the Lua side"),
    ...section(
      "react",
      "Keep the look of the React side, and make it a part of the kit if it isn't one yet",
    ),
    `## Before you're done

Look at each component on the page beside the side I picked, and use it with the mouse and the keyboard. Then run
\`bunx biome check packages/ui\` and \`bunx tsc --noEmit\`, and tell me what still differs and why.`,
  ].join("\n\n");
}

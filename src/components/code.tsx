// the first alternative that matches wins, so a keyword inside a string stays a string
// long brackets ([[ ]], [==[ ]==]) close on the same number of =
const TOKENS =
  /(--\[(=*)\[[\s\S]*?\]\2\]|--[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\[(=*)\[[\s\S]*?\]\4\])|\b(and|break|do|else|elseif|end|false|for|function|goto|if|in|local|nil|not|or|repeat|return|then|true|until|while)\b|\b(0x[\da-fA-F]+|\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)\b|([A-Za-z_]\w*)(?=\s*[({"'])/g;

const KINDS = ["comment", "string", "keyword", "number", "call"] as const;
type Kind = (typeof KINDS)[number];

/** a Lua code cut where its color changes, `kind` missing for the plain parts */
export function luaParts(code: string) {
  const parts: { kind?: Kind; text: string }[] = [];
  let last = 0;
  for (const match of code.matchAll(TOKENS)) {
    const [text, comment, , string, , keyword, number, call] = match;
    const groups = [comment, string, keyword, number, call];
    parts.push({ text: code.slice(last, match.index) });
    parts.push({ kind: KINDS[groups.findIndex((group) => group !== undefined)], text });
    last = match.index + text.length;
  }
  parts.push({ text: code.slice(last) });
  return parts;
}

const COLORS: Record<Kind, string> = {
  comment: "text-dim italic",
  string: "text-perfect",
  keyword: "text-glow",
  number: "text-phi",
  call: "text-[#c9b8ff]",
};

export const Lua = ({ code }: { code: string }) =>
  luaParts(code).map(({ kind, text }, index) =>
    kind ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: a code's parts never move
      <span key={index} className={COLORS[kind]}>
        {text}
      </span>
    ) : (
      text
    ),
  );

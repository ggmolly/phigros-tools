// the first alternative that matches wins, so a keyword inside a string stays a string
// long brackets ([[ ]], [==[ ]==]) close on the same number of =
const TOKENS =
  /(--\[(=*)\[[\s\S]*?\]\2\]|--[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\[(=*)\[[\s\S]*?\]\4\])|\b(and|break|do|else|elseif|end|false|for|function|goto|if|in|local|nil|not|or|repeat|return|then|true|until|while)\b|\b(0x[\da-fA-F]+|\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)\b|([A-Za-z_]\w*)(?=\s*[({"'])/g;

const COLORS = {
  comment: "text-dim italic",
  string: "text-perfect",
  keyword: "text-glow",
  number: "text-phi",
  call: "text-[#c9b8ff]",
};

export function Lua({ code }: { code: string }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const match of code.matchAll(TOKENS)) {
    const kind = match[1]
      ? "comment"
      : match[3]
        ? "string"
        : match[5]
          ? "keyword"
          : match[6]
            ? "number"
            : "call";
    parts.push(code.slice(last, match.index));
    parts.push(
      <span key={match.index} className={COLORS[kind]}>
        {match[0]}
      </span>,
    );
    last = match.index + match[0].length;
  }
  parts.push(code.slice(last));
  return parts;
}

import { Component, type ComponentType, type ReactNode, useEffect, useMemo, useState } from "react";
import { Button, Header, HeaderLine, HeaderTitle } from "../src";
import { ControlList, type Controls, startOf } from "./controls";
import { run, styleOf } from "./live";
import { type Example, importsOf } from "./pages";

class Catch extends Component<{ children: ReactNode }, { error?: Error }> {
  override state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override render() {
    return this.state.error ? <Problem error={this.state.error} /> : this.props.children;
  }
}

function Problem({ error }: { error: Error }) {
  return (
    <pre role="alert" className="whitespace-pre-wrap text-red text-sm">
      {error.message}
    </pre>
  );
}

const STAGE =
  "relative grid grid-cols-1 content-center overflow-clip bg-[#33262e] p-6 contain-layout sm:p-8 [&_dialog[open]:not(:modal)]:static";

/** What a component's code draws, as the game's pages are. */
export function Preview({
  code,
  values,
  rtl = false,
  className = "min-h-36",
}: {
  code: string;
  values?: Record<string, unknown>;
  rtl?: boolean;
  className?: string;
}) {
  const made = useMemo(() => {
    try {
      return { View: run(code) as ComponentType<Record<string, unknown>> };
    } catch (error) {
      return { error: error instanceof Error ? error : new Error(String(error)) };
    }
  }, [code]);
  return (
    <div dir={rtl ? "rtl" : "ltr"} className={`${STAGE} ${className}`}>
      {made.View ? (
        <Catch key={code}>
          <made.View {...values} />
        </Catch>
      ) : (
        <Problem error={made.error} />
      )}
    </div>
  );
}

const COLORS = ["text-dim", "text-perfect", "text-glow", "text-red"];
const TOKENS =
  /(\/\/.*)|("[^"\n]*"|`[^`]*`)|(<\/?[A-Z]\w*|<\/?[a-z][\w-]*|\/?>)|\b(const|return|function|if|true|false|undefined)\b/g;

/** Code with its comments, texts, tags and words of the language colored. */
function Colored({ code }: { code: string }) {
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of code.matchAll(TOKENS)) {
    const kind = match.slice(1).findIndex(Boolean);
    parts.push(
      code.slice(end, match.index),
      <span key={match.index} className={COLORS[kind]}>
        {match[0]}
      </span>,
    );
    end = match.index + match[0].length;
  }
  return [...parts, code.slice(end)];
}

const TEXT = "col-start-1 row-start-1 whitespace-pre p-4 font-mono text-sm/6";

/** The colored code, under a text box one types in. */
function Editor({
  label,
  code,
  onChange,
}: {
  label: string;
  code: string;
  onChange: (code: string) => void;
}) {
  return (
    <div className="max-h-120 overflow-auto bg-black/40">
      <div className="grid min-w-max">
        <pre aria-hidden="true" className={TEXT}>
          <Colored code={code} />{" "}
        </pre>
        <textarea
          aria-label={label}
          dir="ltr"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          value={code}
          onChange={(event) => onChange(event.currentTarget.value)}
          className={`${TEXT} resize-none overflow-hidden bg-clear text-clear caret-white outline-none selection:bg-hd/60 focus-visible:outline-2 focus-visible:outline-glow focus-visible:-outline-offset-2`}
        />
      </div>
    </div>
  );
}

/** An example, its code to change under it. With controls, it's a sandbox. */
export function ExampleBox({
  name,
  code: original,
  controls,
  rtl,
}: Example & { controls?: Controls; rtl: boolean }) {
  const [code, setCode] = useState(original);
  const [values, setValues] = useState(() => startOf(controls ?? {}));
  const [copied, setCopied] = useState("");
  const [shown, setShown] = useState(!!controls);
  useEffect(() => void styleOf(code, original), [code, original]);
  const copy = async () => {
    setCopied(
      await navigator.clipboard.writeText(`${importsOf(code)}\n\n${code}\n`).then(
        () => "Copied",
        () => "The browser refused to copy",
      ),
    );
    setTimeout(setCopied, 2000, "");
  };
  const changed = code !== original;
  return (
    <section>
      <Header className="mb-3">
        <HeaderTitle className="text-xl">{name}</HeaderTitle>
        <HeaderLine />
      </Header>
      <div className={controls ? "grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_19rem]" : ""}>
        <Preview code={code} values={values} rtl={rtl} />
        {controls && (
          <div className="bg-black/40 p-5">
            <ControlList
              controls={controls}
              values={values}
              onChange={(control, value) => setValues((all) => ({ ...all, [control]: value }))}
            />
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 px-1">
        <Button
          look="glass"
          className="min-h-8 text-sm"
          aria-expanded={shown}
          onClick={() => setShown(!shown)}
        >
          {shown ? "Hide the code" : "Edit the code"}
        </Button>
        {shown && (
          <Button look="glass" className="min-h-8 text-sm" onClick={copy}>
            Copy
          </Button>
        )}
        {changed && (
          <Button look="glass" className="min-h-8 text-sm" onClick={() => setCode(original)}>
            Undo my changes
          </Button>
        )}
        <span role="status" className="text-dim text-sm">
          {copied}
        </span>
      </div>
      {shown && (
        <div className="mt-3">
          <Editor label={`Code of ${name}`} code={code} onChange={setCode} />
        </div>
      )}
    </section>
  );
}

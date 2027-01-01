import { type ComponentType, useEffect, useRef, useState } from "react";
import "../../../src/styles/fonts.css";
import "../../../src/styles/base.css";
import "./compare.css";
import { type Kit, play, UNITS } from "./game";
import { type Judged, promptOf, type Verdict } from "./prompt";

const views = import.meta.glob<ComponentType>("./cases/*.tsx", { eager: true, import: "default" });
const scripts = import.meta.glob<string>("./cases/*.lua", {
  eager: true,
  query: "?raw",
  import: "default",
});
const sources = import.meta.glob<string>("@kit/*.lua", {
  eager: true,
  query: "?raw",
  import: "default",
});
// the files of the mod's core that draw phigrospp.ui, in the order scripts/bundle.sh loads them
const ORDER =
  "settings engine icons toast screens colour graph timeline table songs rules form document pages modifiers picker leaderboard";
const kit: Kit[] = ORDER.split(" ").flatMap((name) =>
  Object.entries(sources)
    .filter(([path]) => path.endsWith(`/${name}.lua`))
    .map(([, source]) => ({ name, source })),
);

const only = new URLSearchParams(location.search).get("case");
const cases = Object.entries(scripts).map(([path, script]) => ({
  name: path.replace(/.*\/|\.lua$/g, ""),
  script,
  View: views[path.replace(/lua$/, "tsx")],
}));

const STORE = "verdicts"; // kept, an edit to a case may load the page again
type Verdicts = Partial<Record<string, Verdict>>;

// a slant goes a little past its box, as in the game
const SIDE =
  "relative touch-none overflow-clip select-none [overflow-clip-margin:1rem] [&_dialog]:static";
const CAPTION = "mt-1 mb-2 text-dim";

const CHOICES = [
  { value: undefined, label: "None" },
  { value: "lua", label: "Lua" },
  { value: "react", label: "React" },
] as const;

function VerdictPicker({
  name,
  react,
  value,
  onChange,
}: {
  name: string;
  react: boolean;
  value?: Verdict;
  onChange: (value?: Verdict) => void;
}) {
  return (
    <fieldset className="w-28">
      <legend className={CAPTION}>
        Verdict<span className="sr-only"> for {name}</span>
      </legend>
      {CHOICES.map((choice) => (
        <label
          key={choice.label}
          className="flex min-h-9 items-center gap-2 px-3 has-checked:bg-white has-checked:text-black has-disabled:opacity-40 has-focus-visible:outline-2 has-focus-visible:outline-glow"
        >
          <input
            type="radio"
            name={`verdict-${name}`}
            checked={value === choice.value}
            disabled={choice.value === "react" && !react}
            onChange={() => onChange(choice.value)}
          />
          {choice.label}
        </label>
      ))}
    </fieldset>
  );
}

function Case({
  name,
  script,
  View,
  verdict,
  onVerdict,
}: {
  name: string;
  script: string;
  View?: ComponentType;
  verdict?: Verdict;
  onVerdict: (verdict?: Verdict) => void;
}) {
  const game = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<readonly [number, number]>();
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: kit is another one once its files change
  useEffect(() => {
    let gone = false;
    setError("");
    const playing = play(kit, name, script, game.current!, copy.current, (thrown) =>
      setError(thrown.message),
    );
    playing.then(
      (played) => {
        if (gone) return;
        setSize(played?.size);
        setMissing(!played);
      },
      (thrown: Error) => gone || setError(thrown.message),
    );
    return () => {
      gone = true;
      playing.then((played) => played?.stop()).catch(() => undefined);
    };
  }, [kit, name, script]);
  const box = size && { width: size[0] / UNITS, height: size[1] / UNITS };
  return (
    <section className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-8">
      <div>
        <h2>{name}</h2>
        {error && <pre className="whitespace-pre-wrap text-negative">{error}</pre>}
        {missing && <p>This version of Phigros++ doesn't have it.</p>}
        <div className={missing ? "hidden" : "flex flex-wrap gap-x-12 gap-y-6"}>
          <figure>
            <figcaption className={CAPTION}>Lua</figcaption>
            <div className={SIDE} ref={game} style={box} />
          </figure>
          <figure>
            <figcaption className={CAPTION}>React</figcaption>
            <div className={SIDE} style={box}>
              {View && <View />}
            </div>
          </figure>
          {View && (
            <figure>
              <figcaption className={CAPTION}>Difference</figcaption>
              <div className={`${SIDE} isolate bg-black`} style={box} inert>
                <div ref={copy} className="absolute inset-0 mix-blend-difference" />
                <div className="absolute inset-0 mix-blend-difference">
                  <View />
                </div>
              </div>
            </figure>
          )}
        </div>
      </div>
      <VerdictPicker name={name} react={!!View} value={verdict} onChange={onVerdict} />
    </section>
  );
}

function CopyPrompt({ judged, onClear }: { judged: Judged[]; onClear: () => void }) {
  const [copied, setCopied] = useState("");
  const copy = async () => {
    const done = await navigator.clipboard.writeText(promptOf(judged)).then(
      () => "Copied",
      () => "The browser refused to copy",
    );
    setCopied(done);
    setTimeout(setCopied, 2000, "");
  };
  return (
    <footer className="sticky bottom-0 z-10 flex items-center justify-end gap-4 bg-black px-6 py-3">
      <span role="status" className="text-dim">
        {copied || `${judged.length} verdict${judged.length === 1 ? "" : "s"}`}
      </span>
      <button
        type="button"
        className="min-h-9 px-3 text-dim hover:text-white focus-visible:outline-2 focus-visible:outline-glow disabled:opacity-40"
        disabled={!judged.length}
        onClick={onClear}
      >
        Clear
      </button>
      <button
        type="button"
        className="min-h-9 bg-white px-5 font-medium text-black focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-glow disabled:opacity-40"
        disabled={!judged.length}
        onClick={copy}
      >
        Copy the prompt
      </button>
    </footer>
  );
}

export function Compare() {
  const [verdicts, setVerdicts] = useState<Verdicts>(() =>
    JSON.parse(localStorage.getItem(STORE) ?? "{}"),
  );
  useEffect(() => localStorage.setItem(STORE, JSON.stringify(verdicts)), [verdicts]);
  const judged = cases.flatMap(({ name, View }) => {
    const verdict = verdicts[name];
    return verdict ? [{ name, verdict, react: !!View }] : [];
  });
  return (
    <>
      <main className="grid gap-10 p-6">
        {cases
          .filter(({ name }) => !only || only === name)
          .map((one) => (
            <Case
              key={one.name}
              {...one}
              verdict={verdicts[one.name]}
              onVerdict={(verdict) => setVerdicts((all) => ({ ...all, [one.name]: verdict }))}
            />
          ))}
      </main>
      <CopyPrompt judged={judged} onClear={() => setVerdicts({})} />
    </>
  );
}

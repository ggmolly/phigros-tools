import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { unaccented } from "../catalog";
import { useT } from "../i18n";

export interface Pick {
  id: string;
  label: ReactNode;
  note?: ReactNode;
  image?: string;
  disabled?: boolean;
  run: () => void;
}

const plain = (text: string) => unaccented(text).toLowerCase();

/** how well a query matches a label, in order, -1 for not at all: letters in a row and at word starts count more */
function score(label: string, query: string) {
  const text = plain(label);
  let at = 0;
  let total = 0;
  let last = -2;
  for (let i = 0; i < text.length && at < query.length; i++) {
    if (text[i] !== query[at]) continue;
    total += 1 + (i === last + 1 ? 2 : 0) + (i === 0 || text[i - 1] === " " ? 2 : 0);
    last = i;
    at++;
  }
  return at === query.length ? total : -1;
}

/** the items one of whose labels matches the query, the best first */
export function rank<T>(items: T[], query: string, labels: (item: T) => string[]) {
  const typed = plain(query.trim());
  if (!typed) return items;
  return items
    .map((item) => ({ item, s: Math.max(...labels(item).map((label) => score(label, typed))) }))
    .filter(({ s }) => s >= 0)
    .sort((a, b) => b.s - a.s)
    .map(({ item }) => item);
}

/** a dialog to type in: typed letters narrow the picks, arrows move, Enter runs. open as long as it's rendered */
export function Palette({
  label,
  placeholder,
  none,
  query,
  onQuery,
  picks,
  onClose,
}: {
  label: string;
  placeholder: string;
  none: string;
  query: string;
  onQuery: (query: string) => void;
  picks: Pick[];
  onClose: () => void;
}) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useId();
  const [moved, setAt] = useState(0);
  const at = Math.min(moved, picks.length - 1);
  useEffect(() => dialog.current!.showModal(), []);
  const move = (to: number) => {
    setAt(to);
    document.getElementById(`${list}${to}`)?.scrollIntoView({ block: "nearest" });
  };
  const run = (pick?: Pick) => {
    if (!pick || pick.disabled) return;
    dialog.current!.close();
    pick.run();
  };
  return (
    <dialog ref={dialog} className="palette" closedby="any" aria-label={label} onClose={onClose}>
      <form method="dialog" className="palette-head">
        <input
          className="field"
          role="combobox"
          aria-label={placeholder}
          aria-expanded="true"
          aria-controls={list}
          aria-activedescendant={picks.length ? `${list}${at}` : undefined}
          autoComplete="off"
          enterKeyHint="go"
          placeholder={placeholder}
          value={query}
          onChange={(event) => {
            onQuery(event.target.value);
            setAt(0);
          }}
          onKeyDown={(event) => {
            // Enter also ends a word typed with an input method, as in Japanese
            if (event.nativeEvent.isComposing) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const by = event.key === "ArrowDown" ? 1 : -1;
              if (picks.length) move((at + by + picks.length) % picks.length);
            } else if (event.key === "Enter") {
              event.preventDefault();
              run(picks[at]);
            }
          }}
        />
        {/* biome-ignore lint/a11y/useButtonType: the default submit type closes the method="dialog" form. */}
        <button className="dialog-close" aria-label={t.ppp.close}>
          ×
        </button>
      </form>
      <div id={list} role="listbox" aria-label={label} className="palette-list">
        {picks.map((pick, i) => (
          <button
            key={pick.id}
            id={`${list}${i}`}
            type="button"
            role="option"
            className="pick"
            tabIndex={-1}
            aria-selected={i === at}
            disabled={pick.disabled}
            onPointerMove={() => setAt(i)}
            onClick={() => run(pick)}
          >
            {pick.image && <img src={pick.image} alt="" loading="lazy" />}
            <span>{pick.label}</span>
            {pick.note && <small>{pick.note}</small>}
          </button>
        ))}
      </div>
      {!picks.length && (
        <p className="meta" role="status">
          {none}
        </p>
      )}
    </dialog>
  );
}

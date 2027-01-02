import { Cover, Dialog, DialogClose, DialogHead, DialogTitle, Input } from "judgeline";
import { type ReactNode, useId, useRef, useState } from "react";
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
    <Dialog
      ref={dialog}
      modal
      closedby="any"
      onClose={onClose}
      className="mt-[12svh] w-xl max-w-[calc(100%-1.5rem)] gap-2 px-3 py-3"
    >
      <DialogTitle className="sr-only">{label}</DialogTitle>
      <DialogHead className="gap-1">
        <Input
          className="h-11"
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
        <DialogClose aria-label={t.ppp.close} />
      </DialogHead>
      <div
        id={list}
        role="listbox"
        aria-label={label}
        // what is left over the keyboard of a phone
        className="scroll-thin grid max-h-[min(28rem,50svh)] grid-cols-[minmax(0,1fr)] gap-0.5 overflow-y-auto overscroll-contain"
      >
        {picks.map((pick, i) => (
          <button
            key={pick.id}
            id={`${list}${i}`}
            type="button"
            role="option"
            className="plate mx-1.5 flex min-h-11 items-center gap-3 px-4 py-1 text-start disabled:cursor-default disabled:opacity-40 aria-selected:plate-white aria-selected:text-ink"
            tabIndex={-1}
            aria-selected={i === at}
            disabled={pick.disabled}
            onPointerMove={() => setAt(i)}
            onClick={() => run(pick)}
          >
            {pick.image && (
              <Cover className="h-7 w-12">
                <img src={pick.image} alt="" loading="lazy" />
              </Cover>
            )}
            <span className="truncate">{pick.label}</span>
            {pick.note && (
              <small className="ms-auto max-w-[45%] truncate text-sm opacity-70 *:font-sans">
                {pick.note}
              </small>
            )}
          </button>
        ))}
      </div>
      {!picks.length && (
        <p className="px-2 pb-2 text-dim" role="status">
          {none}
        </p>
      )}
    </Dialog>
  );
}

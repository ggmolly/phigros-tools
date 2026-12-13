import { useEffect, useId, useRef, useState } from "react";
import { type Command, keyName } from "./commands";
import { useEditor, useEditorT } from "./context";

/** how well a query matches a label, in order, -1 for not at all: letters in a row and at word starts count more */
function score(label: string, query: string) {
  const text = label.toLowerCase();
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

// every command by name, Ctrl+K: typed letters narrow it, arrows move, Enter runs
export function Palette({ open, close }: { open: boolean; close: () => void }) {
  const t = useEditorT();
  const { commands } = useEditor();
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useId();
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  useEffect(() => {
    const d = dialog.current!;
    if (open && !d.open) {
      setQuery("");
      setAt(0);
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open]);
  const q = query.trim().toLowerCase();
  const found = commands
    .map((c) => ({ c, s: q ? score(t.commands[c.id], q) : 0 }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.c);
  const run = (c?: Command) => {
    if (!c || (c.when && !c.when())) return;
    close();
    c.run(performance.now());
  };
  return (
    <dialog
      ref={dialog}
      className="editor-palette"
      closedby="any"
      aria-label={t.palette.label}
      onClose={close}
    >
      <input
        className="field"
        aria-label={t.palette.placeholder}
        aria-controls={list}
        placeholder={t.palette.placeholder}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setAt(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const by = event.key === "ArrowDown" ? 1 : -1;
            setAt((i) => (i + by + found.length) % Math.max(1, found.length));
          } else if (event.key === "Enter") {
            event.preventDefault();
            run(found[Math.min(at, found.length - 1)]);
          }
        }}
      />
      <ul id={list} aria-label={t.palette.label} className="editor-palette-list">
        {found.map((c, i) => (
          <li key={c.id}>
            <button
              type="button"
              className="editor-pick"
              tabIndex={-1}
              aria-current={i === at || undefined}
              disabled={!!c.when && !c.when()}
              onPointerMove={() => setAt(i)}
              onClick={() => run(c)}
            >
              <span>{t.commands[c.id]}</span>
              {c.keys[0] && <kbd>{keyName(c.keys[0])}</kbd>}
            </button>
          </li>
        ))}
        {found.length === 0 && <li className="meta">{t.palette.none}</li>}
      </ul>
    </dialog>
  );
}

// the commands a finger needs, at the bottom of the screen on touch screens
export function Toolbar({ palette }: { palette: () => void }) {
  const t = useEditorT();
  const { commands, view } = useEditor();
  const pressed: Partial<Record<Command["id"], boolean>> = {
    snapping: view.snapping,
    multi: view.multi,
  };
  return (
    <div className="editor-toolbar" role="toolbar" aria-label={t.palette.toolbar}>
      {commands
        .filter((c) => c.touch)
        .map((c) => (
          <button
            key={c.id}
            type="button"
            className="editor-tool"
            aria-pressed={pressed[c.id]}
            disabled={!!c.when && !c.when()}
            onClick={() => c.run(performance.now())}
          >
            {t.commands[c.id]}
          </button>
        ))}
      <button type="button" className="editor-tool" onClick={palette}>
        {t.commands.palette}
      </button>
    </div>
  );
}

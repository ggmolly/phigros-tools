import { useState } from "react";
import { Palette, rank } from "../palette";
import { type Command, keyName } from "./commands";
import { useEditor, useEditorT } from "./context";

// every command by name, Ctrl+K
export function Commands({ close }: { close: () => void }) {
  const t = useEditorT();
  const { commands } = useEditor();
  const [query, setQuery] = useState("");
  return (
    <Palette
      {...t.palette}
      query={query}
      onQuery={setQuery}
      picks={rank(commands, query, (c) => [t.commands[c.id]]).map((c) => ({
        id: c.id,
        label: t.commands[c.id],
        note: c.keys[0] && <kbd>{keyName(c.keys[0])}</kbd>,
        disabled: !!c.when && !c.when(),
        run: () => c.run(performance.now()),
      }))}
      onClose={close}
    />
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

import { apply, type Id, type Op, type Project } from "./project";

/** What the editor shows: a new object each time any of it changes. */
export type State = {
  doc: Project;
  /** the selected notes and events */
  selection: ReadonlySet<Id>;
  /** the line being edited */
  line?: Id;
  canUndo: boolean;
  canRedo: boolean;
};

/**
 * An open project and its history. A gesture previews its ops as often as it likes (each preview replaces the last,
 * so a drag is always one set of ops from where it started) then commits them as one step to undo. Every committed
 * step, undo and redo included, is told to `heard` as the ops to apply elsewhere; ops applied elsewhere come in
 * through `remote`, under a running gesture and outside the history.
 */
export function session(start: Project, heard: (ops: Op[]) => void) {
  let state: State = { doc: start, selection: new Set(), canUndo: false, canRedo: false };
  // the document under the gesture, what the gesture did to it and how to take that back
  let base: Project | undefined;
  let held: Op[] = [];
  let back: Op[] = [];
  const undone: Op[][] = [];
  const redone: Op[][] = [];
  const watchers = new Set<() => void>();

  const show = (change: Partial<State>) => {
    state = { ...state, ...change, canUndo: undone.length > 0, canRedo: redone.length > 0 };
    for (const watcher of watchers) watcher();
  };

  const preview = (ops: Op[]) => {
    base ??= state.doc;
    const { doc, inv } = apply(base, ops);
    held = ops;
    back = inv;
    show({ doc });
  };

  const cancel = () => {
    if (!base) return;
    const doc = base;
    base = undefined;
    show({ doc });
  };

  // a step of history: its ops are applied and what takes them back joins the other pile
  const step = (from: Op[][], to: Op[][]) => {
    cancel();
    const ops = from.pop();
    if (!ops) return;
    const { doc, inv } = apply(state.doc, ops);
    to.push(inv);
    show({ doc });
    heard(ops);
  };

  return {
    get state() {
      return state;
    },
    /** For useSyncExternalStore, with `state` as the snapshot. */
    subscribe(watcher: () => void) {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
    preview,
    cancel,
    /** Ends the gesture as one step, of `ops` when given instead of the last preview. */
    commit(ops?: Op[]) {
      if (ops) preview(ops);
      if (!base) return;
      base = undefined;
      if (!held.length) return;
      undone.push(back);
      redone.length = 0;
      show({});
      heard(held);
    },
    undo: () => step(undone, redone),
    redo: () => step(redone, undone),
    remote(ops: Op[]) {
      const under = apply(base ?? state.doc, ops).doc;
      if (!base) return show({ doc: under });
      base = under;
      preview(held);
    },
    select(ids: Iterable<Id>, line = state.line) {
      show({ selection: new Set(ids), line });
    },
  };
}

export type Session = ReturnType<typeof session>;

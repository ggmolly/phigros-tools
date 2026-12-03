import { useId, useState } from "react";
import { EASES, ease } from "../../editor/ease";
import { flipSide, moveEdge, setEvents, setHold, setSpeed, setType, setX } from "../../editor/edit";
import { type Ev, type Note, type Op, type Project, TPB, TRACKS } from "../../editor/project";
import { round } from "../../editor/time";
import { useEditor, useEditorT } from "./context";

const TYPES = ["tap", "drag", "hold", "flick"] as const;
// each ease as its curve in a 1 by 1 box, y up
const CURVES = EASES.map(
  (_, i) =>
    `M${Array.from({ length: 33 }, (_, k) => `${k / 32} ${(1 - ease(i + 1, k / 32)).toFixed(3)}`).join("L")}`,
);

/** what the objects share, undefined when they differ */
function shared<T, V>(list: T[], get: (o: T) => V) {
  const first = get(list[0]!);
  return list.every((o) => get(o) === first) ? first : undefined;
}

const shown = (v?: number) => (v === undefined ? undefined : String(+v.toFixed(4)));

/** The ops of a typed number, none while it isn't one. */
export const numeric =
  (ops: (base: Project, v: number) => Op[]) =>
  (base: Project, text: string): Op[] => {
    const v = text.trim() ? Number(text) : Number.NaN;
    return Number.isFinite(v) ? ops(base, v) : [];
  };

/**
 * A value typed in, previewed as `ops` from the document before the first keystroke and one step once left. `value`
 * is none when the selected objects differ.
 */
export function Field({
  label,
  value,
  ops,
  bare,
  disabled,
  inputMode = "decimal",
}: {
  label: string;
  value?: string;
  ops: (base: Project, text: string) => Op[];
  /** the label is only read out, as in a row whose heading names it */
  bare?: boolean;
  disabled?: boolean;
  inputMode?: "decimal" | "text";
}) {
  const t = useEditorT();
  const { session } = useEditor();
  const [draft, setDraft] = useState<{ text: string; base: Project }>();
  const id = useId();
  const input = (
    <input
      id={id}
      className="field"
      inputMode={inputMode}
      aria-label={bare ? label : undefined}
      disabled={disabled}
      placeholder={value === undefined ? t.inspector.mixed : undefined}
      value={draft?.text ?? value ?? ""}
      onChange={(event) => {
        const base = draft?.base ?? session.state.doc;
        setDraft({ text: event.target.value, base });
        session.preview(ops(base, event.target.value));
      }}
      onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      onBlur={() => {
        session.commit();
        setDraft(undefined);
      }}
    />
  );
  if (bare) return input;
  return (
    <div className="editor-field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {input}
    </div>
  );
}

/** The selected notes and events: how many, and what they are, each change one step. */
export function Inspector() {
  const { state } = useEditor();
  const { doc, selection } = state;
  const notes = doc.lines.flatMap((line) => line.notes.filter((n) => selection.has(n.id)));
  const events = doc.lines.flatMap((line) =>
    TRACKS.flatMap((track) => line[track].filter((e) => selection.has(e.id))),
  );
  return (
    <>
      {notes.length > 0 && <Notes notes={notes} />}
      {events.length > 0 && <Events events={events} />}
    </>
  );
}

function Notes({ notes }: { notes: Note[] }) {
  const t = useEditorT();
  const { session, state } = useEditor();
  const { doc } = state;
  const ids = notes.map((n) => n.id);
  const holds = notes.filter((n) => n.type === 3);
  const type = shared(notes, (n) => n.type);
  const above = shared(notes, (n) => n.above);
  return (
    <section className="editor-inspector" aria-label={t.inspector.count(notes.length)}>
      <p className="meta">{t.inspector.count(notes.length)}</p>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset's default styling would need a reset. */}
      <div className="seg" role="group" aria-label={t.inspector.type}>
        {TYPES.map((name, i) => (
          <button
            key={name}
            type="button"
            className="seg-option"
            aria-pressed={type === i + 1}
            onClick={() => session.commit(setType(doc, ids, (i + 1) as Note["type"]))}
          >
            {t.lane[name]}
          </button>
        ))}
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset's default styling would need a reset. */}
      <div className="seg" role="group" aria-label={t.inspector.side}>
        {[true, false].map((side) => (
          <button
            key={String(side)}
            type="button"
            className="seg-option"
            aria-pressed={above === side}
            onClick={() =>
              session.commit(
                flipSide(
                  doc,
                  notes.filter((n) => n.above !== side).map((n) => n.id),
                ),
              )
            }
          >
            {side ? t.lane.above : t.lane.below}
          </button>
        ))}
      </div>
      <div className="editor-inspector-fields">
        <Field
          label={t.inspector.x}
          value={shown(shared(notes, (n) => n.x))}
          ops={numeric((base, v) => setX(base, ids, v))}
        />
        <Field
          label={t.inspector.speed}
          value={shown(shared(notes, (n) => n.speed))}
          ops={numeric((base, v) => setSpeed(base, ids, v))}
        />
        {holds.length > 0 && (
          <Field
            label={t.inspector.hold}
            value={shown(shared(holds, (n) => n.hold / TPB))}
            ops={numeric((base, v) => holds.flatMap((n) => setHold(base, n.id, round(v * TPB))))}
          />
        )}
      </div>
    </section>
  );
}

function Events({ events }: { events: Ev[] }) {
  const t = useEditorT();
  const { session, state } = useEditor();
  const ids = events.map((e) => e.id);
  const kind = shared(events, (e) => e.ease);
  const beat = (edge: "start" | "end") =>
    numeric((base, v) => ids.flatMap((id) => moveEdge(base, id, edge, round(v * TPB))));
  const value = (k: "from" | "to") => numeric((base, v) => setEvents(base, ids, k, v));
  return (
    <section className="editor-inspector" aria-label={t.events.label}>
      <p className="meta">{t.events.selected(events.length)}</p>
      <div className="editor-inspector-fields">
        <Field
          label={t.events.start}
          value={shown(shared(events, (e) => e.start / TPB))}
          ops={beat("start")}
        />
        <Field
          label={t.events.end}
          value={shown(shared(events, (e) => e.end / TPB))}
          ops={beat("end")}
        />
        <Field
          label={t.events.from}
          value={shown(shared(events, (e) => e.from))}
          ops={value("from")}
        />
        <Field label={t.events.to} value={shown(shared(events, (e) => e.to))} ops={value("to")} />
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset's default styling would need a reset. */}
      <div className="editor-eases" role="group" aria-label={t.events.ease}>
        {EASES.map((name, i) => (
          <button
            key={name}
            type="button"
            className="editor-ease"
            aria-label={name}
            title={name}
            aria-pressed={kind === i + 1}
            onClick={() => session.commit(setEvents(state.doc, ids, "ease", i + 1))}
          >
            <svg viewBox="-0.3 -0.4 1.6 1.8" aria-hidden="true">
              <path d={CURVES[i]} />
            </svg>
          </button>
        ))}
      </div>
    </section>
  );
}

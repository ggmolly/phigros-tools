import {
  Button,
  ChoiceGroup,
  cx,
  FieldLabel,
  Input,
  Segments,
  Select,
  Setting,
  Switch,
} from "judgeline";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  EASES,
  type Ev,
  fill,
  flipSide,
  moveEdge,
  type Note,
  type Op,
  type Project,
  QUICK_EASES,
  round,
  setFields,
  setHold,
  setType,
  TPB,
  TRACKS,
  type Track,
} from "../../coo";
import { mimeOf } from "../../editor/pez";
import { Note as Small } from "../primitives";
import { colourOf, hex, useEditor, useEditorT } from "./context";
import { FIELDS, Fold, Labeled, Press, SMALL } from "./controls";
import { curvePath } from "./curve";

const TYPES = ["tap", "drag", "hold", "flick"] as const;
const BEZIER = 0;
// a select as wide as the boxes one types in
const SELECT =
  "h-8.5 w-[calc(100%-0.25rem)] bg-black/60 [&_select]:overflow-hidden [&_select]:whitespace-nowrap [&_select]:ps-2.5 [&_select]:text-start [&_select]:text-base";
const EASE_LIST = "grid grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-1 px-1 basis-full";
// the curve is drawn in a box of 1 by 1
const THIN = "[vector-effect:non-scaling-stroke]";
const DASHED = "stroke-dim [stroke-dasharray:2_3]";
// a note's fields of Phira as they are when absent
const NOTE = {
  alpha: 1,
  size: 1,
  visible: 999999,
  yOffset: 0,
  tint: 0xffffff,
  hitTint: -1,
  reach: 1,
};

/** what the objects share, undefined when they differ */
function shared<T, V>(list: T[], get: (o: T) => V) {
  const first = get(list[0]!);
  return list.every((o) => get(o) === first) ? first : undefined;
}

const shown = (v?: number) => (v === undefined ? undefined : String(+v.toFixed(4)));

/** the ops of a typed number, none while it isn't one */
export const numeric =
  (ops: (base: Project, v: number) => Op[]) =>
  (base: Project, text: string): Op[] => {
    const v = text.trim() ? Number(text) : Number.NaN;
    return Number.isFinite(v) ? ops(base, v) : [];
  };

// previews `ops` from the document before the first keystroke, commits one step once left
// `value` is undefined when the selected objects differ
export function Field({
  label,
  value,
  ops,
  bare,
  disabled,
  placeholder,
  inputMode = "decimal",
}: {
  label: string;
  value?: string;
  ops: (base: Project, text: string) => Op[];
  /** the label is only read out, as in a row whose heading names it */
  bare?: boolean;
  disabled?: boolean;
  placeholder?: string;
  inputMode?: "decimal" | "text";
}) {
  const t = useEditorT();
  const { session } = useEditor();
  const [draft, setDraft] = useState<{ text: string; base: Project }>();
  const input = (
    <Input
      className="h-8.5 px-2.5"
      inputMode={inputMode}
      aria-label={bare ? label : undefined}
      disabled={disabled}
      placeholder={value === undefined ? t.inspector.mixed : placeholder}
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
  return bare ? input : <Labeled label={label}>{input}</Labeled>;
}

/** a labeled switch, committed at once */
export function Toggle({
  label,
  checked,
  ops,
}: {
  label: string;
  checked: boolean;
  ops: (base: Project, on: boolean) => Op[];
}) {
  const { session } = useEditor();
  return (
    <Setting className="min-h-8.5 flex-nowrap! justify-between self-end">
      <FieldLabel className="text-dim text-sm">{label}</FieldLabel>
      <Switch
        className="h-6 w-13"
        checked={checked}
        onChange={(event) => session.commit(ops(session.state.doc, event.target.checked))}
      />
    </Setting>
  );
}

/** a labeled select, committed at once */
export function Choice({
  label,
  value,
  options,
  ops,
}: {
  label: string;
  value: string;
  options: [string, string][];
  ops: (base: Project, value: string) => Op[];
}) {
  const { session } = useEditor();
  return (
    <Labeled label={label}>
      <Select
        className={SELECT}
        value={value}
        onChange={(event) => session.commit(ops(session.state.doc, event.target.value))}
      >
        {options.map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </Select>
    </Labeled>
  );
}

/** a color, previewed while picked and committed once the picker closes */
export function Colour({
  label,
  value,
  ops,
}: {
  label: string;
  value?: number;
  ops: (base: Project, colour: number) => Op[];
}) {
  const { session } = useEditor();
  const input = useRef<HTMLInputElement>(null);
  const base = useRef<Project>(undefined);
  // the browser says `change` when the picker closes, React's onChange is the native `input`
  useEffect(() => {
    const el = input.current!;
    const done = () => {
      session.commit();
      base.current = undefined;
    };
    el.addEventListener("change", done);
    return () => el.removeEventListener("change", done);
  }, [session]);
  return (
    <label className="grid content-start gap-2 text-dim text-sm">
      {label}
      <input
        ref={input}
        type="color"
        className="slanted mx-1 h-8 w-20 cursor-pointer border border-white/50 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0"
        value={hex(value ?? 0xffffff)}
        onChange={(event) => {
          base.current ??= session.state.doc;
          session.preview(ops(base.current, colourOf(event.target.value)));
        }}
      />
    </label>
  );
}

/** how a sheet lays out its fields and the buttons between them */
export const SHEET = "flex flex-wrap items-end gap-x-4 gap-y-2.5 px-1 not-first:mt-4";

/** a section of the inspector, named and counted */
function Sheet({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={SHEET} aria-label={title}>
      <Small className="self-center">{title}</Small>
      {children}
    </section>
  );
}

export function Inspector() {
  const { state } = useEditor();
  const { doc, selection } = state;
  const notes = doc.lines.flatMap((line) => line.notes.filter((n) => selection.has(n.id)));
  const events = doc.lines.flatMap((line) =>
    TRACKS.flatMap((track) =>
      line[track].filter((e) => selection.has(e.id)).map((e) => ({ e, track })),
    ),
  );
  return (
    <>
      {notes.length > 0 && <Notes notes={notes} />}
      {notes.length === 2 && <Fill notes={notes} />}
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
  const set = (k: string) => numeric((base, v) => setFields(base, ids, k, v));
  const own = (k: keyof typeof NOTE) => shown(shared(notes, (n) => n[k] ?? NOTE[k]));
  const hitTint = shared(notes, (n) => n.hitTint ?? -1);
  const sounds = filesOf(doc, "audio/");
  return (
    <Sheet title={t.list.notes(notes.length)}>
      <Segments aria-label={t.inspector.type}>
        {TYPES.map((name, i) => (
          <Press
            key={name}
            pressed={type === i + 1}
            onClick={() => session.commit(setType(doc, ids, (i + 1) as Note["type"]))}
          >
            {t.lane[name]}
          </Press>
        ))}
      </Segments>
      <Segments aria-label={t.inspector.side}>
        {[true, false].map((side) => (
          <Press
            key={String(side)}
            pressed={above === side}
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
          </Press>
        ))}
      </Segments>
      <div className={FIELDS}>
        <Field label={t.inspector.x} value={shown(shared(notes, (n) => n.x))} ops={set("x")} />
        <Field
          label={t.inspector.speed}
          value={shown(shared(notes, (n) => n.speed))}
          ops={set("speed")}
        />
        {holds.length > 0 && (
          <Field
            label={t.inspector.hold}
            value={shown(shared(holds, (n) => n.hold / TPB))}
            ops={numeric((base, v) => holds.flatMap((n) => setHold(base, n.id, round(v * TPB))))}
          />
        )}
      </div>
      <Fold title={t.note.more}>
        <div className={FIELDS}>
          <Toggle
            label={t.note.fake}
            checked={shared(notes, (n) => !!n.fake) ?? false}
            ops={(base, on) => setFields(base, ids, "fake", on)}
          />
          <Field label={t.note.alpha} value={own("alpha")} ops={set("alpha")} />
          <Field label={t.note.size} value={own("size")} ops={set("size")} />
          <Field
            label={t.note.visible}
            value={own("visible") === String(NOTE.visible) ? "" : own("visible")}
            placeholder={t.note.always}
            ops={(base, text) =>
              text.trim()
                ? numeric((b, v) => setFields(b, ids, "visible", v))(base, text)
                : setFields(base, ids, "visible", NOTE.visible)
            }
          />
          <Field label={t.note.yOffset} value={own("yOffset")} ops={set("yOffset")} />
          <Field label={t.note.reach} value={own("reach")} ops={set("reach")} />
          <Colour
            label={t.note.tint}
            value={shared(notes, (n) => n.tint ?? NOTE.tint)}
            ops={(base, c) => setFields(base, ids, "tint", c)}
          />
          <Toggle
            label={t.note.hitTint}
            checked={hitTint !== undefined && hitTint >= 0}
            ops={(base, on) => setFields(base, ids, "hitTint", on ? 0xffffff : -1)}
          />
          {hitTint !== undefined && hitTint >= 0 && (
            <Colour
              label={t.note.hitColour}
              value={hitTint}
              ops={(base, c) => setFields(base, ids, "hitTint", c)}
            />
          )}
          <Choice
            label={t.note.sound}
            value={shared(notes, (n) => n.sound ?? "") ?? ""}
            options={[["", t.note.ownSound], ...sounds.map((f): [string, string] => [f, f])]}
            ops={(base, v) => setFields(base, ids, "sound", v)}
          />
        </div>
        {sounds.length === 0 && <Small>{t.note.noSounds}</Small>}
      </Fold>
    </Sheet>
  );
}

// notes between two notes, every 1/divisor beat, their x along an ease
function Fill({ notes }: { notes: Note[] }) {
  const t = useEditorT();
  const { session, state, view } = useEditor();
  const [a, b] = [...notes].sort((m, n) => m.beat - n.beat) as [Note, Note];
  const [type, setTypeOf] = useState<Note["type"]>(a.type);
  const [easing, setEasing] = useState(1);
  return (
    <Sheet title={t.fill.title}>
      <Segments aria-label={t.inspector.type}>
        {TYPES.map((name, i) => (
          <Press
            key={name}
            pressed={type === i + 1}
            onClick={() => setTypeOf((i + 1) as Note["type"])}
          >
            {t.lane[name]}
          </Press>
        ))}
      </Segments>
      <Labeled label={t.events.ease} className="w-44">
        <Select
          className={SELECT}
          value={easing}
          onChange={(e) => setEasing(Number(e.target.value))}
        >
          {QUICK_EASES.map((n) => (
            <option key={n} value={n}>
              {EASES[n - 1]}
            </option>
          ))}
        </Select>
      </Labeled>
      <Button
        look="glass"
        className={SMALL}
        onClick={() => {
          const made = fill(state.doc, a.id, b.id, view.divisor, type, easing);
          session.commit(made.ops);
          session.select(made.ids);
        }}
      >
        {t.fill.run(view.divisor)}
      </Button>
    </Sheet>
  );
}

function Events({ events }: { events: { e: Ev; track: Track }[] }) {
  const t = useEditorT();
  const list = events.map(({ e }) => e);
  const ids = list.map((e) => e.id);
  const track = shared(events, (x) => x.track);
  const beat = (edge: "start" | "end") =>
    numeric((base, v) => ids.flatMap((id) => moveEdge(base, id, edge, round(v * TPB))));
  const value = (k: "from" | "to") =>
    track === "color" ? (
      <Colour
        key={k}
        label={t.events[k]}
        value={shared(list, (e) => e[k])}
        ops={(base, c) => setFields(base, ids, k, c)}
      />
    ) : (
      <Field
        key={k}
        label={t.events[k]}
        inputMode={track === "text" ? "text" : "decimal"}
        value={
          track === "text"
            ? (shared(list, (e) => e[k] as unknown as string) ?? undefined)
            : shown(shared(list, (e) => e[k]))
        }
        ops={
          track === "text"
            ? (base, text) => setFields(base, ids, k, text)
            : numeric((base, v) => setFields(base, ids, k, v))
        }
      />
    );
  return (
    <Sheet title={t.events.selected(events.length)}>
      <div className={FIELDS}>
        <Field
          label={t.events.start}
          value={shown(shared(list, (e) => e.start / TPB))}
          ops={beat("start")}
        />
        <Field
          label={t.events.end}
          value={shown(shared(list, (e) => e.end / TPB))}
          ops={beat("end")}
        />
        {track !== undefined && [value("from"), value("to")]}
      </div>
      {track !== "text" && <Eases events={list} />}
    </Sheet>
  );
}

// the favorite eases first, every other one in a disclosure, the curve of the selection with its crop and, for a
// bezier, its two handles to drag
function Eases({ events }: { events: Ev[] }) {
  const t = useEditorT();
  const { session, state } = useEditor();
  const ids = events.map((e) => e.id);
  const kind = shared(events, (e) => e.ease);
  const one = events.length === 1 || kind !== undefined ? events[0]! : undefined;
  const svg = useRef<SVGSVGElement>(null);
  const pick = (n: number) => (
    <Press
      key={n}
      className="px-0"
      aria-label={n === BEZIER ? t.events.bezier : EASES[n - 1]}
      title={n === BEZIER ? t.events.bezier : EASES[n - 1]}
      pressed={kind === n}
      onClick={() => session.commit(setFields(state.doc, ids, "ease", n))}
    >
      <svg
        viewBox="-0.3 -0.4 1.6 1.8"
        aria-hidden="true"
        className="size-5 fill-none stroke-[1.5] stroke-current"
      >
        <path className={THIN} d={n === BEZIER ? "M0 1C0.4 1 0.6 0 1 0" : curvePath({ ease: n })} />
      </svg>
    </Press>
  );
  // a handle of the bezier dragged: (x1, y1) or (x2, y2) follow the pointer in the curve's box
  const drag = (which: 1 | 2) => (event: React.PointerEvent<SVGCircleElement>) => {
    const box = svg.current!.getBoundingClientRect();
    const base = session.state.doc;
    const at = (p: { clientX: number; clientY: number }) => [
      Math.min(1, Math.max(0, ((p.clientX - box.left) / box.width) * 1.4 - 0.2)),
      1.2 - ((p.clientY - box.top) / box.height) * 1.4,
    ];
    const el = event.currentTarget;
    el.setPointerCapture(event.pointerId);
    const move = (p: PointerEvent) => {
      const [x, y] = at(p).map((v) => Math.round(v * 1000) / 1000) as [number, number];
      session.preview([
        ...setFields(base, ids, `x${which}`, x),
        ...setFields(base, ids, `y${which}`, y),
      ]);
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      session.commit();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up, { once: true });
  };
  return (
    <>
      <ChoiceGroup aria-label={t.events.ease} className={EASE_LIST}>
        {QUICK_EASES.map(pick)}
      </ChoiceGroup>
      <Fold title={t.events.allEases}>
        <ChoiceGroup aria-label={t.events.allEases} className={EASE_LIST}>
          {[BEZIER, ...EASES.map((_, i) => i + 1).filter((n) => !QUICK_EASES.includes(n))].map(
            pick,
          )}
        </ChoiceGroup>
      </Fold>
      {one && (
        <div className="flex basis-full flex-wrap items-start gap-4">
          <svg
            ref={svg}
            viewBox="-0.2 -0.2 1.4 1.4"
            role="img"
            aria-label={t.events.curve}
            className="size-32 shrink-0 touch-none fill-none"
          >
            <rect x="0" y="0" width="1" height="1" className={cx(THIN, DASHED)} />
            <path d={curvePath(one, 64)} className={cx(THIN, "stroke-2 stroke-current")} />
            {one.ease === BEZIER &&
              ([1, 2] as const).map((which) => {
                const x = (which === 1 ? one.x1 : one.x2) ?? which - 1;
                const y = (which === 1 ? one.y1 : one.y2) ?? which - 1;
                return (
                  <g key={which}>
                    <line
                      x1={which - 1}
                      y1={2 - which}
                      x2={x}
                      y2={1 - y}
                      className={cx(THIN, DASHED)}
                    />
                    <circle
                      cx={x}
                      cy={1 - y}
                      r="0.05"
                      className="cursor-grab fill-glow"
                      onPointerDown={drag(which)}
                    />
                  </g>
                );
              })}
          </svg>
          <div className={cx(FIELDS, "flex-1 basis-36!")}>
            <Field
              label={t.events.left}
              value={shown(shared(events, (e) => e.left ?? 0))}
              ops={numeric((base, v) => setFields(base, ids, "left", v))}
            />
            <Field
              label={t.events.right}
              value={shown(shared(events, (e) => e.right ?? 1))}
              ops={numeric((base, v) => setFields(base, ids, "right", v))}
            />
          </div>
        </div>
      )}
    </>
  );
}

/** the file names of a project of a kind of MIME type, for its selects */
export const filesOf = (doc: Project, kind: string) =>
  doc.files.filter((f) => (f.mime || mimeOf(f.id)).startsWith(kind)).map((f) => f.id);

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  addLine,
  difficulty,
  type Id,
  LEVELS,
  type Line,
  type Op,
  remove,
  removeLine,
  reorder,
  setFields,
  setStage,
  TRACKS,
  tickOf,
  type UiPart,
} from "../../coo";
import { mimeOf } from "../../editor/pez";
import { MAX_AUDIO } from "../../editor-pair";
import { Check } from "./check";
import { useEditor, useEditorT } from "./context";
import { Effects } from "./effects";
import { storeAudio, storeCover, storeFile } from "./files";
import type { Media } from "./index";
import { Choice, Field, filesOf, Inspector, numeric, Toggle } from "./inspector";
import { Timing } from "./timing";

const TABS = ["lines", "selection", "timing", "song", "files", "effects", "check"] as const;
type Tab = (typeof TABS)[number];
const TEXTS = ["title", "composer", "charter", "illustrator"] as const;
const UI: UiPart[] = ["pause", "combonumber", "combo", "score", "bar", "name", "level"];
const ASPECTS: [number, string][] = [
  [16 / 9, "16:9"],
  [4 / 3, "4:3"],
  [3 / 2, "3:2"],
  [21 / 9, "21:9"],
  [1, "1:1"],
];

/** sets `media` of the open project, which its panels store */
type Setter = { setMedia: (media: Media) => void };

export function Panels({ setMedia }: Setter) {
  const t = useEditorT();
  const { issues, taps, state } = useEditor();
  const [tab, setTab] = useState<Tab>("lines");
  const { doc, selection } = state;
  // notes and events only: a check may select tempo points or lines
  const picked = doc.lines.reduce(
    (n, line) =>
      n +
      line.notes.filter((o) => selection.has(o.id)).length +
      TRACKS.reduce((m, k) => m + line[k].filter((o) => selection.has(o.id)).length, 0),
    0,
  );
  const effect = [...doc.effects, ...doc.videos].some((o) => selection.has(o.id));
  // a tap shows the Timing tab, where its BPM is
  useEffect(() => {
    if (taps.length) setTab("timing");
  }, [taps]);
  // the selection opens its tab from the list of lines, and gives it back once empty
  useEffect(() => {
    setTab((tab) =>
      picked && tab === "lines" ? "selection" : !picked && tab === "selection" ? "lines" : tab,
    );
  }, [picked]);
  useEffect(() => {
    if (effect) setTab("effects");
  }, [effect]);
  return (
    <section className="panel editor-panels">
      <div className="tabs editor-tabs" role="tablist" aria-label={t.tabs.label}>
        {TABS.filter((id) => id !== "selection" || picked).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            className="tab"
            aria-selected={tab === id}
            aria-current={tab === id || undefined}
            onClick={() => setTab(id)}
          >
            {t.tabs[id]}
            {id === "selection" && ` (${picked})`}
            {id === "check" && issues.length > 0 && ` (${issues.length})`}
          </button>
        ))}
      </div>
      <div className="editor-panel" role="tabpanel">
        {tab === "lines" && <Lines />}
        {tab === "selection" && <Inspector />}
        {tab === "timing" && <Timing />}
        {tab === "song" && <Song setMedia={setMedia} />}
        {tab === "files" && <Files />}
        {tab === "effects" && <Effects />}
        {tab === "check" && <Check />}
      </div>
    </section>
  );
}

/** how many parents a line has above it */
function depthOf(lines: Line[], line: Line) {
  let depth = 0;
  for (let at = line.parent; at && depth < lines.length; depth++)
    at = lines.find((l) => l.id === at)?.parent;
  return depth;
}

function Lines() {
  const t = useEditorT();
  const { session, state, marks, clock } = useEditor();
  const { doc } = state;
  const { lines } = doc;
  const add = (like?: Id) => {
    const made = addLine(doc, like, tickOf(marks, clock.now()));
    session.commit(made.ops);
    session.select([], made.id);
  };
  const drop = (i: number) => {
    const id = lines[i]!.id;
    session.commit(removeLine(doc, id));
    if (state.line === id) session.select([], (lines[i + 1] ?? lines[i - 1])?.id);
  };
  const active = lines.find((l) => l.id === state.line);
  return (
    <div className="editor-lines-tab">
      <ol className="editor-lines">
        {lines.map((line, i) => (
          <li
            key={line.id}
            className="editor-line"
            style={{ paddingInlineStart: `${depthOf(lines, line)}rem` }}
          >
            <button
              type="button"
              className="editor-pick"
              aria-pressed={state.line === line.id}
              onClick={() => session.select([], line.id)}
            >
              <span className="num">
                {t.lines.line(i)}
                {line.name && ` ${line.name}`}
              </span>
              <span className="meta">{t.list.notes(line.notes.length)}</span>
            </button>
            <button
              type="button"
              className="editor-icon"
              aria-label={t.lines.up}
              disabled={i === 0}
              onClick={() => session.commit(reorder(doc, line.id, i - 1))}
            >
              ↑
            </button>
            <button
              type="button"
              className="editor-icon"
              aria-label={t.lines.down}
              disabled={i === lines.length - 1}
              onClick={() => session.commit(reorder(doc, line.id, i + 1))}
            >
              ↓
            </button>
            <button
              type="button"
              className="editor-icon"
              aria-label={t.lines.delete}
              onClick={() => drop(i)}
            >
              ×
            </button>
          </li>
        ))}
      </ol>
      <div className="editor-row">
        <button type="button" className="btn btn-ghost" onClick={() => add()}>
          {t.lines.add}
        </button>
        {active && (
          <button type="button" className="btn btn-ghost" onClick={() => add(active.id)}>
            {t.lines.addLike}
          </button>
        )}
      </div>
      {active && <LineSheet line={active} index={lines.indexOf(active)} />}
    </div>
  );
}

// a line's own fields of Phira: a parent that would make a loop isn't offered
function LineSheet({ line, index }: { line: Line; index: number }) {
  const t = useEditorT();
  const { state } = useEditor();
  const { doc } = state;
  // the lines that don't have this one above them
  const free = doc.lines.filter((l) => {
    for (let at: Line | undefined = l; at; at = doc.lines.find((p) => p.id === at!.parent))
      if (at.id === line.id) return false;
    return true;
  });
  return (
    <section className="editor-inspector editor-line-sheet" aria-label={t.lines.line(index)}>
      <p className="meta">{t.lines.line(index)}</p>
      <div className="editor-inspector-fields">
        <Field
          label={t.lines.name}
          inputMode="text"
          value={line.name ?? ""}
          ops={(base, v) => setFields(base, [line.id], "name", v)}
        />
        <Choice
          label={t.lines.parent}
          value={line.parent ?? ""}
          options={[
            ["", t.lines.noParent],
            ...free.map((l): [string, string] => [l.id, t.lines.line(doc.lines.indexOf(l))]),
          ]}
          ops={(base, v) => setFields(base, [line.id], "parent", v)}
        />
        {line.parent && (
          <Toggle
            label={t.lines.turns}
            checked={!!line.turns}
            ops={(base, on) => setFields(base, [line.id], "turns", on)}
          />
        )}
        <Choice
          label={t.lines.texture}
          value={line.texture ?? ""}
          options={[
            ["", t.lines.noTexture],
            ...filesOf(doc, "image/").map((f): [string, string] => [f, f]),
          ]}
          ops={(base, v) => setFields(base, [line.id], "texture", v)}
        />
        <Choice
          label={t.lines.ui}
          value={line.ui ?? ""}
          options={[["", t.lines.noUi], ...UI.map((p): [string, string] => [p, t.lines.parts[p]])]}
          ops={(base, v) => setFields(base, [line.id], "ui", v)}
        />
        <Toggle
          label={t.lines.covers}
          checked={line.covers ?? true}
          ops={(base, on) => setFields(base, [line.id], "covers", on)}
        />
      </div>
    </section>
  );
}

function Song({ setMedia }: Setter) {
  const t = useEditorT();
  const { session, state, song } = useEditor();
  const { meta, id } = state.doc;
  const checked = useDeferredValue(state.doc);
  const guess = useMemo(() => Math.round(difficulty(checked) * 10) / 10, [checked]);
  const [error, setError] = useState<string>();
  const refused = (why: "size" | "decode") =>
    setError(why === "size" ? t.song.tooBig : t.song.undecodable);

  const pickAudio = async (file?: File) => {
    if (!file) return;
    setError(undefined);
    const stored = await storeAudio(id, file);
    if (typeof stored === "string") return refused(stored);
    setMedia({ song: stored });
    session.commit([
      {
        op: "set",
        id: "meta",
        k: "audio",
        v: { hash: stored.hash, size: stored.size, type: stored.type },
      },
    ]);
  };
  const pickCover = async (file?: File) => {
    if (!file) return;
    setError(undefined);
    const stored = await storeCover(id, file);
    if (stored === "decode") return refused(stored);
    setMedia({ cover: stored });
    session.commit([{ op: "set", id: "meta", k: "cover", v: stored.hash }]);
  };
  const length = song?.duration ?? 0;

  return (
    <div className="editor-song">
      {TEXTS.map((k) => (
        <Field
          key={k}
          label={t.song[k]}
          value={meta[k]}
          inputMode="text"
          ops={(_, v) => [{ op: "set", id: "meta", k, v }]}
        />
      ))}
      <Choice
        label={t.song.level}
        value={meta.level}
        options={LEVELS.map((level) => [level, level])}
        ops={(_, v) => [{ op: "set", id: "meta", k: "level", v }]}
      />
      <Field
        label={t.song.difficulty}
        value={String(meta.difficulty)}
        ops={numeric((_, v) => (v >= 0 ? [{ op: "set", id: "meta", k: "difficulty", v }] : []))}
      />
      {guess > 0 && (
        <div className="editor-estimate">
          <span className="num">{t.song.estimate(guess.toFixed(1))}</span>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={guess === meta.difficulty}
            onClick={() => session.commit([{ op: "set", id: "meta", k: "difficulty", v: guess }])}
          >
            {t.song.useEstimate}
          </button>
          <p className="meta">{t.song.estimateNote}</p>
        </div>
      )}
      <div className="editor-file">
        <span className="field-label">{t.song.audio}</span>
        <p className="meta">
          {song
            ? t.song.audioInfo(
                song.type,
                ((song.size ?? song.bytes.length) / 2 ** 20).toFixed(1),
                `${Math.floor(length / 60)}:${String(Math.floor(length % 60)).padStart(2, "0")}`,
              )
            : t.song.noAudio}
        </p>
        <label className="btn btn-ghost">
          {t.song.chooseAudio}
          <input
            className="file-input"
            type="file"
            accept="audio/*,.ogg,.webm,.mp3,.m4a,.wav,.flac"
            onChange={(event) => {
              void pickAudio(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
      </div>
      <div className="editor-file">
        <span className="field-label">{t.song.cover}</span>
        {!meta.cover && <p className="meta">{t.song.noCover}</p>}
        <label className="btn btn-ghost">
          {t.song.chooseCover}
          <input
            className="file-input"
            type="file"
            accept="image/*"
            onChange={(event) => {
              void pickCover(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
      </div>
      {error && <p className="warning editor-error">{error}</p>}
      <StageSettings />
    </div>
  );
}

// how Phira shows the chart: the picture's dim, the screen's shape
function StageSettings() {
  const t = useEditorT().stageSettings;
  const { state } = useEditor();
  const { doc } = state;
  const known = ASPECTS.some(([a]) => Math.abs(a - doc.aspect) < 1e-4);
  return (
    <section className="editor-stage-settings" aria-label={t.title}>
      <h3 className="field-label">{t.title}</h3>
      <div className="editor-inspector-fields">
        <Field
          label={t.dim}
          value={String(+doc.dim.toFixed(3))}
          ops={numeric((base, v) => (v >= 0 && v <= 1 ? setStage(base, "dim", v) : []))}
        />
        <Choice
          label={t.aspect}
          value={known ? String(ASPECTS.find(([a]) => Math.abs(a - doc.aspect) < 1e-4)![0]) : ""}
          options={[
            ...(known ? [] : [["", (+doc.aspect.toFixed(3)).toString()] as [string, string]]),
            ...ASPECTS.map(([a, name]): [string, string] => [String(a), name]),
          ]}
          ops={(base, v) => (v ? setStage(base, "aspect", Number(v)) : [])}
        />
        <Toggle
          label={t.forceAspect}
          checked={doc.forceAspect}
          ops={(base, on) => setStage(base, "forceAspect", on)}
        />
        <Toggle
          label={t.uiFix}
          checked={doc.uiFix}
          ops={(base, on) => setStage(base, "uiFix", on)}
        />
      </div>
      <p className="meta">{t.note}</p>
    </section>
  );
}

// the files the chart's lines, notes, effects and videos name, stored with the project
function Files() {
  const t = useEditorT().files;
  const { session, state } = useEditor();
  const { doc } = state;
  const [busy, setBusy] = useState(false);
  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    const ops: Op[] = [];
    for (const file of list)
      ops.push(
        ...(await storeFile(
          session.state.doc,
          file.name,
          new Uint8Array(await file.arrayBuffer()),
          file.type || mimeOf(file.name),
        )),
      );
    setBusy(false);
    session.commit(ops);
  };
  return (
    <div className="editor-files">
      {doc.files.length === 0 ? (
        <p className="meta">{t.empty}</p>
      ) : (
        <ul className="editor-lines">
          {doc.files.map((f) => (
            <li key={f.id} className="editor-line">
              <span className="editor-pick">
                <span>{f.id}</span>
                <span className="meta">
                  {t.info(f.mime, (f.size / 2 ** 20).toFixed(2))}
                  {f.size > MAX_AUDIO && ` · ${t.big}`}
                </span>
              </span>
              <button
                type="button"
                className="editor-icon"
                aria-label={t.remove(f.id)}
                onClick={() => session.commit(remove(doc, [f.id]))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className="btn btn-ghost editor-add" aria-disabled={busy}>
        {t.add}
        <input
          className="file-input"
          type="file"
          multiple
          onChange={(event) => {
            void add(event.target.files);
            event.target.value = "";
          }}
        />
      </label>
      <p className="meta">{t.note}</p>
    </div>
  );
}

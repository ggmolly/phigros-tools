import { useEffect, useMemo, useState } from "react";
import { estimate } from "../../editor/difficulty";
import { addLine, removeLine, reorder } from "../../editor/edit";
import { type Meta, TRACKS } from "../../editor/project";
import type { ProjectFile } from "../../editor/projects";
import { Check } from "./check";
import { useEditor, useEditorT } from "./context";
import { storeAudio, storeCover } from "./files";
import { Field, Inspector, numeric } from "./inspector";
import { Timing } from "./timing";

const TABS = ["lines", "selection", "timing", "song", "check"] as const;
type Tab = (typeof TABS)[number];
const LEVELS: Meta["level"][] = ["EZ", "HD", "IN", "AT", "SP"];
const TEXTS = ["title", "composer", "charter", "illustrator"] as const;

type Files = {
  setSong: (song: ProjectFile) => void;
  setCover: (cover: ProjectFile) => void;
};

/** The project's lines, the selection, tempo, song and checks, a tab each. */
export function Panels(files: Files) {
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
        {tab === "song" && <Song {...files} />}
        {tab === "check" && <Check />}
      </div>
    </section>
  );
}

function Lines() {
  const t = useEditorT();
  const { session, state } = useEditor();
  const { doc } = state;
  const { lines } = doc;
  const add = () => {
    const made = addLine(doc);
    session.commit(made.ops);
    session.select([], made.id);
  };
  const remove = (i: number) => {
    const id = lines[i]!.id;
    session.commit(removeLine(id));
    if (state.line === id) session.select([], (lines[i + 1] ?? lines[i - 1])?.id);
  };
  return (
    <ol className="editor-lines">
      {lines.map((line, i) => (
        <li key={line.id} className="editor-line">
          <button
            type="button"
            className="editor-pick"
            aria-pressed={state.line === line.id}
            onClick={() => session.select([], line.id)}
          >
            <span className="num">{t.lines.line(i)}</span>
            <span className="meta">{t.lines.notes(line.notes.length)}</span>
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
            onClick={() => remove(i)}
          >
            ×
          </button>
        </li>
      ))}
      <li>
        <button type="button" className="btn btn-ghost editor-add" onClick={add}>
          {t.lines.add}
        </button>
      </li>
    </ol>
  );
}

function Song({ setSong, setCover }: Files) {
  const t = useEditorT();
  const { session, state, song, chart } = useEditor();
  const { meta, id } = state.doc;
  const guess = useMemo(() => estimate(chart, meta.level), [chart, meta.level]);
  const [error, setError] = useState<string>();
  const refused = (why: "size" | "decode") =>
    setError(why === "size" ? t.song.tooBig : t.song.undecodable);

  const pickAudio = async (file?: File) => {
    if (!file) return;
    setError(undefined);
    const stored = await storeAudio(id, file);
    if (typeof stored === "string") return refused(stored);
    setSong(stored);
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
    setCover(stored);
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
      <label className="editor-field">
        <span className="field-label">{t.song.level}</span>
        <select
          className="field"
          value={meta.level}
          onChange={(event) =>
            session.commit([{ op: "set", id: "meta", k: "level", v: event.target.value }])
          }
        >
          {LEVELS.map((level) => (
            <option key={level}>{level}</option>
          ))}
        </select>
      </label>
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
    </div>
  );
}

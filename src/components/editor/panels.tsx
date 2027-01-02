import {
  Alert,
  Bar,
  Button,
  ChevronDown,
  ChevronUp,
  Cross,
  cx,
  FileUploadButton,
  Tab,
  Tabs,
} from "judgeline";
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
import { Note } from "../primitives";
import { Check } from "./check";
import { useEditor, useEditorT } from "./context";
import { FIELDS, ICON, Pick, Press, ROW, SMALL, UPLOAD } from "./controls";
import { Effects } from "./effects";
import { AUDIO, storeAudio, storeCover, storeFile } from "./files";
import type { Media } from "./index";
import { Choice, Field, filesOf, Inspector, numeric, SHEET, Toggle } from "./inspector";
import { Timing } from "./timing";

const TABS = ["lines", "selection", "timing", "song", "files", "effects", "check"] as const;
const TEXTS = ["title", "composer", "charter", "illustrator"] as const;
const UI: UiPart[] = ["pause", "combonumber", "combo", "score", "bar", "name", "level"];
const ASPECTS: [number, string][] = [
  [16 / 9, "16:9"],
  [4 / 3, "4:3"],
  [3 / 2, "3:2"],
  [21 / 9, "21:9"],
  [1, "1:1"],
];
const ITEM = "flex items-center gap-1.5";
const MEDIA = "grid content-start justify-items-start gap-1.5";
const SMALL_UPLOAD = cx(SMALL, UPLOAD);

/** sets `media` of the open project, which its panels store */
type Setter = { setMedia: (media: Media) => void };

export function Panels({ setMedia }: Setter) {
  const t = useEditorT();
  const { issues, taps, state, testing } = useEditor();
  const { doc, selection } = state;
  const [tab, setTab] = useState<(typeof TABS)[number]>(doc.meta.audio ? "lines" : "song");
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
    <section
      data-scrolls
      className={cx(
        "flex min-h-0 flex-col gap-2 bg-black/45 px-3 pt-1 pb-3 max-[56em]:order-4 max-[56em]:h-96",
        testing && "hidden!",
      )}
    >
      <Tabs
        role="tablist"
        aria-label={t.tabs.label}
        className="mx-1 min-h-8 shrink-0 gap-y-1 self-start px-2"
      >
        {TABS.filter((id) => id !== "selection" || picked).map((id) => (
          <Tab
            key={id}
            role="tab"
            className="-my-1 min-h-10 px-3.5 text-[0.9375rem]! sm:px-4"
            aria-selected={tab === id}
            aria-current={tab === id || undefined}
            onClick={() => setTab(id)}
          >
            {t.tabs[id]}
            {id === "selection" && ` (${picked})`}
            {id === "check" && issues.length > 0 && ` (${issues.length})`}
          </Tab>
        ))}
      </Tabs>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto overflow-x-clip" role="tabpanel">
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
    <div className="grid gap-3 px-1">
      <ol className="grid gap-1">
        {lines.map((line, i) => (
          <li
            key={line.id}
            className={ITEM}
            style={{ paddingInlineStart: `${depthOf(lines, line)}rem` }}
          >
            <Pick
              aside={t.list.notes(line.notes.length)}
              className="min-w-0 flex-1"
              pressed={state.line === line.id}
              onClick={() => session.select([], line.id)}
            >
              <span className="truncate">
                {t.lines.line(i)}
                {line.name && ` ${line.name}`}
              </span>
            </Pick>
            <Press
              className={ICON}
              aria-label={t.lines.up}
              disabled={i === 0}
              onClick={() => session.commit(reorder(doc, line.id, i - 1))}
            >
              <ChevronUp className="size-4" />
            </Press>
            <Press
              className={ICON}
              aria-label={t.lines.down}
              disabled={i === lines.length - 1}
              onClick={() => session.commit(reorder(doc, line.id, i + 1))}
            >
              <ChevronDown className="size-4" />
            </Press>
            <Press className={ICON} aria-label={t.lines.delete} onClick={() => drop(i)}>
              <Cross className="size-4" />
            </Press>
          </li>
        ))}
      </ol>
      <div className={ROW}>
        <Button look="glass" className={SMALL} onClick={() => add()}>
          {t.lines.add}
        </Button>
        {active && (
          <Button look="glass" className={SMALL} onClick={() => add(active.id)}>
            {t.lines.addLike}
          </Button>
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
    <section className={SHEET} aria-label={t.lines.line(index)}>
      <Note>{t.lines.line(index)}</Note>
      <div className={FIELDS}>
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
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,11rem),1fr))] gap-x-5 gap-y-3 px-1">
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
        <div className={cx(ROW, "col-span-full gap-x-4")}>
          <span>{t.song.estimate(guess.toFixed(1))}</span>
          <Button
            look="glass"
            className={SMALL}
            disabled={guess === meta.difficulty}
            onClick={() => session.commit([{ op: "set", id: "meta", k: "difficulty", v: guess }])}
          >
            {t.song.useEstimate}
          </Button>
          <Note className="basis-full">{t.song.estimateNote}</Note>
        </div>
      )}
      <div className={MEDIA}>
        <h3 className="text-sm">{t.song.audio}</h3>
        <Note className="wrap-anywhere">
          {song
            ? t.song.audioInfo(
                song.type,
                ((song.size ?? song.bytes.length) / 2 ** 20).toFixed(1),
                `${Math.floor(length / 60)}:${String(Math.floor(length % 60)).padStart(2, "0")}`,
              )
            : t.song.noAudio}
        </Note>
        <FileUploadButton
          className={SMALL_UPLOAD}
          accept={AUDIO}
          onFiles={([file]) => void pickAudio(file)}
          onReject={() => refused("decode")}
        >
          {t.song.chooseAudio}
        </FileUploadButton>
      </div>
      <div className={MEDIA}>
        <h3 className="text-sm">{t.song.cover}</h3>
        {!meta.cover && <Note>{t.song.noCover}</Note>}
        <FileUploadButton
          className={SMALL_UPLOAD}
          accept="image/*"
          onFiles={([file]) => void pickCover(file)}
          onReject={() => refused("decode")}
        >
          {t.song.chooseCover}
        </FileUploadButton>
      </div>
      {error && <Alert className="col-span-full text-sm">{error}</Alert>}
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
    <section className="col-span-full mt-1 grid gap-2" aria-label={t.title}>
      <h3>{t.title}</h3>
      <div className={FIELDS}>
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
      <Note>{t.note}</Note>
    </section>
  );
}

// the files the chart's lines, notes, effects and videos name, stored with the project
function Files() {
  const t = useEditorT().files;
  const { session, state } = useEditor();
  const { doc } = state;
  const [busy, setBusy] = useState(false);
  const add = async (list: File[]) => {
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
    <div className="grid justify-items-start gap-2 px-1">
      {doc.files.length === 0 ? (
        <Note>{t.empty}</Note>
      ) : (
        <ul className="grid w-full gap-1">
          {doc.files.map((f) => (
            <li key={f.id} className={ITEM}>
              <Bar className="min-h-8 min-w-0 flex-1 flex-wrap justify-between gap-x-3 gap-y-0 px-5 text-sm">
                <span className="wrap-anywhere">{f.id}</span>
                <span className="text-dim">
                  {t.info(f.mime, (f.size / 2 ** 20).toFixed(2))}
                  {f.size > MAX_AUDIO && ` · ${t.big}`}
                </span>
              </Bar>
              <Press
                className={ICON}
                aria-label={t.remove(f.id)}
                onClick={() => session.commit(remove(doc, [f.id]))}
              >
                <Cross className="size-4" />
              </Press>
            </li>
          ))}
        </ul>
      )}
      <FileUploadButton
        className={SMALL_UPLOAD}
        multiple
        disabled={busy}
        onFiles={(files) => void add(files)}
      >
        {t.add}
      </FileUploadButton>
      <Note>{t.note}</Note>
    </div>
  );
}

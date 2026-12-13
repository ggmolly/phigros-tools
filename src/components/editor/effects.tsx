import { useEffect, useState } from "react";
import {
  addEffect,
  addVideo,
  clearVar,
  EASES,
  type Effect,
  type Id,
  type Project,
  QUICK_EASES,
  remove,
  round,
  setFields,
  setVar,
  shaders,
  TPB,
  tickOf,
  type Uniform,
  uniforms,
  type Video,
} from "../../coo";
import { FILE, loadFile } from "../../editor/projects";
import { useEditor, useEditorT } from "./context";
import { storeFile } from "./files";
import { Choice, Field, filesOf, numeric, Toggle } from "./inspector";

// a custom shader starts as a working one with a uniform to try
const TEMPLATE = `#version 100
precision mediump float;

varying lowp vec2 uv;
uniform sampler2D screenTexture;
uniform float time;

uniform float strength; // %0.5% 0..1

void main() {
  vec4 c = texture2D(screenTexture, uv);
  gl_FragColor = vec4(mix(c.rgb, vec3(1.0) - c.rgb, strength), c.a);
}
`;
const VIDEO_VARS: Uniform[] = [
  { name: "alpha", default: [1], min: 0, max: 1 },
  { name: "dim", default: [0], min: 0, max: 1 },
];
const SCALES = ["crop", "inside", "fit"] as const;

const valuesOf = (v: number | number[]) => (typeof v === "number" ? [v] : v);
const isText = (mime: string) => mime.startsWith("text/") || mime === "application/octet-stream";

/** "1, 0.5" as [1, 0.5] when it has `size` numbers */
function vector(text: string, size: number) {
  const values = text.split(",").map((x) => (x.trim() ? Number(x) : Number.NaN));
  return values.length === size && values.every(Number.isFinite) ? values : undefined;
}

/** the text of a project's file, loaded again when its hash changes */
function useText(doc: Project, name?: string) {
  const hash = doc.files.find((f) => f.id === name)?.hash;
  const [text, setText] = useState<string>();
  useEffect(() => {
    setText(undefined);
    if (!name || !hash) return;
    let live = true;
    void loadFile(doc.id, FILE(name)).then((file) => {
      if (live && file) setText(new TextDecoder().decode(file.bytes));
    });
    return () => {
      live = false;
    };
  }, [doc.id, name, hash]);
  return text;
}

export function Effects() {
  const t = useEditorT().effects;
  const { session, state, marks, clock } = useEditor();
  const { doc, selection } = state;
  const at = Math.max(0, round(tickOf(marks, clock.now())));
  const videos = filesOf(doc, "video/");
  const add = (made: { ops: Parameters<typeof session.commit>[0]; id: Id }) => {
    session.commit(made.ops);
    session.select([made.id]);
  };
  const custom = async () => {
    const taken = new Set(doc.files.map((f) => f.id));
    let n = 1;
    while (taken.has(`shader-${n}.glsl`)) n++;
    const name = `shader-${n}.glsl`;
    const put = await storeFile(doc, name, new TextEncoder().encode(TEMPLATE), "text/plain");
    const effect = addEffect(doc, at, at + TPB * doc.meta.bar, name);
    add({ ops: [...put, ...effect.ops], id: effect.id });
  };
  return (
    <div className="editor-effects">
      <section className="editor-effects-list" aria-label={t.effects}>
        <h3 className="field-label">{t.effects}</h3>
        {doc.effects.length === 0 && <p className="meta">{t.noEffects}</p>}
        <ul className="editor-lines">
          {doc.effects.map((e) => (
            <li key={e.id} className="editor-line">
              <button
                type="button"
                className="editor-pick"
                aria-pressed={selection.has(e.id)}
                onClick={() => session.select([e.id])}
              >
                <span>{e.shader}</span>
                <span className="meta num">
                  {t.span(+(e.start / TPB).toFixed(3), +(e.end / TPB).toFixed(3))}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="editor-row">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => add(addEffect(doc, at, at + TPB * doc.meta.bar, shaders()[0]!))}
          >
            {t.add}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void custom()}>
            {t.custom}
          </button>
        </div>
      </section>
      <section className="editor-effects-list" aria-label={t.videos}>
        <h3 className="field-label">{t.videos}</h3>
        {doc.videos.length === 0 && (
          <p className="meta">{videos.length ? t.noVideos : t.noVideoFiles}</p>
        )}
        <ul className="editor-lines">
          {doc.videos.map((v) => (
            <li key={v.id} className="editor-line">
              <button
                type="button"
                className="editor-pick"
                aria-pressed={selection.has(v.id)}
                onClick={() => session.select([v.id])}
              >
                <span>{v.file}</span>
                <span className="meta num">{t.from(+(v.beat / TPB).toFixed(3))}</span>
              </button>
            </li>
          ))}
        </ul>
        {videos.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost editor-add"
            onClick={() => add(addVideo(doc, at, videos[0]!))}
          >
            {t.addVideo}
          </button>
        )}
      </section>
      {doc.effects
        .filter((e) => selection.has(e.id))
        .map((e) => (
          <EffectSheet key={e.id} effect={e} />
        ))}
      {doc.videos
        .filter((v) => selection.has(v.id))
        .map((v) => (
          <VideoSheet key={v.id} video={v} />
        ))}
    </div>
  );
}

function EffectSheet({ effect }: { effect: Effect }) {
  const t = useEditorT().effects;
  const { session, state } = useEditor();
  const { doc } = state;
  const ids = [effect.id];
  const preset = shaders().includes(effect.shader);
  const text = useText(doc, preset ? undefined : effect.shader);
  const list = preset ? uniforms(effect.shader) : text === undefined ? [] : uniforms(text);
  const edge = (k: "start" | "end") =>
    numeric((base, v) => setFields(base, ids, k, round(v * TPB)));
  return (
    <div className="editor-inspector editor-effect-sheet">
      <div className="editor-inspector-fields">
        <Choice
          label={t.shader}
          value={effect.shader}
          options={[
            ...shaders().map((s): [string, string] => [s, s]),
            ...doc.files.filter((f) => isText(f.mime)).map((f): [string, string] => [f.id, f.id]),
          ]}
          ops={(base, v) => setFields(base, ids, "shader", v)}
        />
        <Field
          label={t.start}
          value={String(+(effect.start / TPB).toFixed(4))}
          ops={edge("start")}
        />
        <Field label={t.end} value={String(+(effect.end / TPB).toFixed(4))} ops={edge("end")} />
        <Toggle
          label={t.global}
          checked={!!effect.global}
          ops={(base, on) => setFields(base, ids, "global", on)}
        />
      </div>
      {list.map((u) => (
        <VarRow key={u.name} of={effect.id} uniform={u} />
      ))}
      {!preset && text !== undefined && <ShaderText name={effect.shader} text={text} />}
      <button
        type="button"
        className="btn btn-ghost btn-danger"
        onClick={() => session.commit(remove(doc, ids))}
      >
        {t.remove}
      </button>
    </div>
  );
}

function VideoSheet({ video }: { video: Video }) {
  const t = useEditorT().effects;
  const { session, state } = useEditor();
  const { doc } = state;
  const ids = [video.id];
  return (
    <div className="editor-inspector editor-effect-sheet">
      <div className="editor-inspector-fields">
        <Choice
          label={t.file}
          value={video.file}
          options={filesOf(doc, "video/").map((f) => [f, f])}
          ops={(base, v) => setFields(base, ids, "file", v)}
        />
        <Field
          label={t.beat}
          value={String(+(video.beat / TPB).toFixed(4))}
          ops={numeric((base, v) => setFields(base, ids, "beat", round(v * TPB)))}
        />
        <Choice
          label={t.scale}
          value={String(video.scale ?? 0)}
          options={SCALES.map((s, i) => [String(i), t.scales[s]])}
          ops={(base, v) => setFields(base, ids, "scale", Number(v))}
        />
      </div>
      {VIDEO_VARS.map((u) => (
        <VarRow key={u.name} of={video.id} uniform={u} />
      ))}
      <button
        type="button"
        className="btn btn-ghost btn-danger"
        onClick={() => session.commit(remove(doc, ids))}
      >
        {t.remove}
      </button>
    </div>
  );
}

// a uniform held at a value, or going to another along an ease over the effect's time
function VarRow({ of, uniform }: { of: Id; uniform: Uniform }) {
  const t = useEditorT().effects;
  const { session, state } = useEditor();
  const { doc } = state;
  const v = doc.vars.find((x) => x.of === of && x.name === uniform.name);
  const size = uniform.default.length;
  const from = v ? valuesOf(v.from) : uniform.default;
  const to = v ? valuesOf(v.to) : from;
  const ease = v?.ease ?? 1;
  const [moving, setMoving] = useState(to.some((x, i) => x !== from[i]));
  const said = (values: number[]) => values.map((x) => +x.toFixed(4)).join(", ");
  const range =
    size === 4
      ? ` (${t.channels})`
      : uniform.min !== undefined && uniform.max !== undefined
        ? ` (${uniform.min} – ${uniform.max})`
        : "";
  return (
    <fieldset className="editor-var">
      <legend className="field-label">
        {uniform.name}
        {range}
      </legend>
      <Field
        label={moving ? t.fromValue : t.value}
        inputMode="text"
        value={said(from)}
        ops={(base, text) => {
          const f = vector(text, size);
          return f ? setVar(base, of, uniform.name, f, moving ? to : f, ease) : [];
        }}
      />
      {moving && (
        <>
          <Field
            label={t.toValue}
            inputMode="text"
            value={said(to)}
            ops={(base, text) => {
              const end = vector(text, size);
              return end ? setVar(base, of, uniform.name, from, end, ease) : [];
            }}
          />
          <Choice
            label={t.ease}
            value={String(ease)}
            options={[...new Set([...QUICK_EASES, ease])].map((n) => [
              String(n),
              EASES[n - 1] ?? String(n),
            ])}
            ops={(base, n) => setVar(base, of, uniform.name, from, to, Number(n))}
          />
        </>
      )}
      <div className="editor-row">
        <button
          type="button"
          className="btn btn-ghost"
          aria-pressed={moving}
          onClick={() => {
            if (moving) session.commit(setVar(doc, of, uniform.name, from, from, ease));
            setMoving(!moving);
          }}
        >
          {moving ? t.hold : t.animate}
        </button>
        {v && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              session.commit(clearVar(doc, of, uniform.name));
              setMoving(false);
            }}
          >
            {t.reset}
          </button>
        )}
      </div>
    </fieldset>
  );
}

// a shader file's GLSL, saved once left, its compile log under it as it's typed
function ShaderText({ name, text }: { name: string; text: string }) {
  const t = useEditorT().effects;
  const { session } = useEditor();
  const [draft, setDraft] = useState(text);
  const [log, setLog] = useState("");
  useEffect(() => setDraft(text), [text]);
  useEffect(() => {
    let live = true;
    void import("../../player/effects").then(({ shaderLog }) => live && setLog(shaderLog(draft)));
    return () => {
      live = false;
    };
  }, [draft]);
  return (
    <label className="editor-field editor-shader">
      <span className="field-label">{t.glsl(name)}</span>
      <textarea
        className="field editor-code"
        spellCheck={false}
        value={draft}
        rows={14}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={async () => {
          if (draft === text) return;
          const doc = session.state.doc;
          session.commit(await storeFile(doc, name, new TextEncoder().encode(draft), "text/plain"));
        }}
      />
      {log ? (
        <pre className="warning editor-log" role="status">
          {log}
        </pre>
      ) : (
        <span className="meta">{t.compiles}</span>
      )}
    </label>
  );
}

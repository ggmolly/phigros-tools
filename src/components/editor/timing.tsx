import { useState } from "react";
import {
  addBpm,
  bpmFits,
  type Keep,
  moveBpm,
  removeBpm,
  setBpm,
  setOffset,
  tapBpm,
} from "../../editor/edit";
import { TPB } from "../../editor/project";
import { tickOf } from "../../editor/time";
import { useEditor, useEditorT, useFrame } from "./context";
import { Field, numeric } from "./inspector";

const NUDGES = [-5, -1, 1, 5];
const KEEPS: Keep[] = ["beat", "time"];

/** a tick as bar:beat, both counted from 1 */
function barBeat(tick: number, bar: number) {
  const beats = tick / TPB;
  const at = Math.floor(beats / bar);
  return `${at + 1}:${+(beats - at * bar + 1).toFixed(3)}`;
}

/** the tick of a bar:beat the user typed, a bare bar being its first beat */
function tickOfText(text: string, bar: number) {
  const [, b, n = "1"] = /^\s*(\d+)(?::(\d+(?:\.\d+)?))?\s*$/.exec(text) ?? [];
  const beats = (Number(b) - 1) * bar + Number(n) - 1;
  return b && Number(b) >= 1 && Number(n) >= 1 ? Math.round(beats * TPB) : undefined;
}

/** The tempo points, how a change to them treats the notes, the tap for BPM and the offset. */
export function Timing() {
  const t = useEditorT().timing;
  const { session, state, marks, clock, seek, taps, tap } = useEditor();
  const { doc } = state;
  const { bar } = doc.meta;
  const [keep, setKeep] = useState<Keep>("beat");
  // the point in effect at the playhead, and whether a new point fits there
  const [at, setAt] = useState(0);
  const [free, setFree] = useState(false);
  useFrame((now) => {
    setAt(
      Math.max(
        0,
        marks.findLastIndex((m) => m.sec <= now),
      ),
    );
    setFree(bpmFits(doc, tickOf(marks, now)));
  });

  const current = doc.bpm[at] ?? doc.bpm[0]!;
  const tapped = tapBpm(taps);
  const rounded = tapped === undefined ? undefined : Math.round(tapped * 100) / 100;
  const nudge = (ms: number) =>
    session.commit(setOffset(doc, Math.round(doc.offset * 1e6 + ms * 1e3) / 1e6));
  const stamp = (sec: number) =>
    `${Math.floor(sec / 60)}:${(sec % 60).toFixed(3).padStart(6, "0")}`;

  return (
    <div className="editor-timing">
      <section>
        <h3 className="field-label">{t.points}</h3>
        <ol className="editor-bpms">
          {doc.bpm.map((b, i) => (
            <li key={b.id} className="editor-bpm">
              <button
                type="button"
                className="editor-pick editor-bpm-pick num"
                aria-pressed={i === at}
                aria-label={t.goTo}
                onClick={() => seek(marks[i]!.sec, true)}
              >
                {stamp(marks[i]!.sec)}
              </button>
              <Field
                bare
                label={t.bar}
                value={barBeat(b.beat, bar)}
                disabled={i === 0}
                ops={(base, text) => {
                  const tick = tickOfText(text, bar);
                  return tick === undefined ? [] : moveBpm(base, b.id, tick, keep);
                }}
              />
              <Field
                bare
                label={t.bpm}
                value={String(+b.bpm.toFixed(3))}
                ops={numeric((base, bpm) => (bpm > 0 ? setBpm(base, b.id, bpm, keep) : []))}
              />
              <button
                type="button"
                className="editor-icon"
                aria-label={t.delete}
                disabled={i === 0}
                onClick={() => session.commit(removeBpm(doc, b.id, keep))}
              >
                ×
              </button>
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="btn editor-add"
          disabled={!free}
          onClick={() => session.commit(addBpm(doc, tickOf(marks, clock.now()), current.bpm, keep))}
        >
          {t.add}
        </button>
        <p className="meta">{t.stays}</p>
      </section>

      <section>
        <h3 className="field-label">{t.keep}</h3>
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset's default styling would need a reset. */}
        <div className="seg" role="group" aria-label={t.keep}>
          {KEEPS.map((k) => (
            <button
              key={k}
              type="button"
              className="seg-option"
              aria-pressed={keep === k}
              onClick={() => setKeep(k)}
            >
              {k === "beat" ? t.keepBeat : t.keepTime}
            </button>
          ))}
        </div>
        <p className="meta">{keep === "beat" ? t.keepBeatNote : t.keepTimeNote}</p>
      </section>

      <section>
        <h3 className="field-label">{t.tap}</h3>
        <button
          type="button"
          className="btn editor-tap"
          onPointerDown={(event) => tap(event.timeStamp)}
        >
          {t.tap}
        </button>
        <p className="meta">{t.tapNote}</p>
        {rounded !== undefined && (
          <div className="editor-tapped">
            <span className="num">{t.tapBpm(rounded.toFixed(2))}</span>
            <button
              type="button"
              className="btn"
              onClick={() => {
                session.commit(setBpm(doc, current.id, rounded, keep));
                tap();
              }}
            >
              {t.tapUse}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => tap()}>
              {t.tapReset}
            </button>
          </div>
        )}
      </section>

      <section className="editor-offset">
        <div className="editor-field">
          <span className="field-label">{t.offset}</span>
          <div className="stepper">
            {NUDGES.slice(0, 2).map((ms) => (
              <button key={ms} type="button" className="step" onClick={() => nudge(ms)}>
                {t.nudge(ms)}
              </button>
            ))}
            <Field
              bare
              label={t.offset}
              value={String(+(doc.offset * 1000).toFixed(3))}
              ops={numeric((base, ms) => setOffset(base, ms / 1000))}
            />
            {NUDGES.slice(2).map((ms) => (
              <button key={ms} type="button" className="step" onClick={() => nudge(ms)}>
                {t.nudge(ms)}
              </button>
            ))}
          </div>
        </div>
        <p className="meta">{t.offsetNote}</p>
        <Field
          label={t.barBeats}
          value={String(bar)}
          ops={numeric((_, beats) =>
            Number.isInteger(beats) && beats >= 1
              ? [{ op: "set", id: "meta", k: "bar", v: beats }]
              : [],
          )}
        />
      </section>
    </div>
  );
}

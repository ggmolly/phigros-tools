import { Button, Cross, cx, Segments } from "judgeline";
import { useState } from "react";
import {
  addBpm,
  bpmFits,
  type Keep,
  moveBpm,
  removeBpm,
  setBpm,
  setOffset,
  TPB,
  tapBpm,
  tickOf,
} from "../../coo";
import { Note } from "../primitives";
import { useEditor, useEditorT, useFrame } from "./context";
import { ICON, Press, ROW, SMALL } from "./controls";
import { Field, numeric } from "./inspector";

const NUDGES = [-5, -1, 1, 5];
const KEEPS: Keep[] = ["beat", "time"];
const PART = "grid justify-items-start gap-2";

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
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] items-start gap-4 px-1">
      <section className={PART}>
        <h3>{t.points}</h3>
        <ol className="grid gap-1">
          {doc.bpm.map((b, i) => (
            <li key={b.id} className="flex items-center gap-2">
              <Press
                className="min-w-24 shrink-0"
                pressed={i === at}
                aria-label={t.goTo}
                onClick={() => seek(marks[i]!.sec, true)}
              >
                {stamp(marks[i]!.sec)}
              </Press>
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
              <Press
                className={ICON}
                aria-label={t.delete}
                disabled={i === 0}
                onClick={() => session.commit(removeBpm(doc, b.id, keep))}
              >
                <Cross className="size-4" />
              </Press>
            </li>
          ))}
        </ol>
        <Button
          className={cx(SMALL, "ms-1")}
          disabled={!free}
          onClick={() => session.commit(addBpm(doc, tickOf(marks, clock.now()), current.bpm, keep))}
        >
          {t.add}
        </Button>
        <Note>{t.stays}</Note>
      </section>

      <section className={PART}>
        <h3>{t.keep}</h3>
        <Segments aria-label={t.keep}>
          {KEEPS.map((k) => (
            <Press key={k} className="px-5" pressed={keep === k} onClick={() => setKeep(k)}>
              {k === "beat" ? t.keepBeat : t.keepTime}
            </Press>
          ))}
        </Segments>
        <Note>{keep === "beat" ? t.keepBeatNote : t.keepTimeNote}</Note>
      </section>

      <section className={PART}>
        <h3>{t.tap}</h3>
        <Button
          className="mx-2 min-h-14 min-w-48 text-xl"
          onPointerDown={(event) => tap(event.timeStamp)}
        >
          {t.tap}
        </Button>
        <Note>{t.tapNote}</Note>
        {rounded !== undefined && (
          <div className={ROW}>
            <span className="text-2xl">{t.tapBpm(rounded.toFixed(2))}</span>
            <Button
              className={SMALL}
              onClick={() => {
                session.commit(setBpm(doc, current.id, rounded, keep));
                tap();
              }}
            >
              {t.tapUse}
            </Button>
            <Button look="glass" className={SMALL} onClick={() => tap()}>
              {t.tapReset}
            </Button>
          </div>
        )}
      </section>

      <section className={PART}>
        <Field
          label={t.offset}
          value={String(+(doc.offset * 1000).toFixed(3))}
          ops={numeric((base, ms) => setOffset(base, ms / 1000))}
        />
        <div className={ROW}>
          {NUDGES.map((ms) => (
            <Button key={ms} className={SMALL} onClick={() => nudge(ms)}>
              {t.nudge(ms)}
            </Button>
          ))}
        </div>
        <Note>{t.offsetNote}</Note>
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

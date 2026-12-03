import { useRef } from "react";
import { PEAKS_PER_SECOND } from "../../editor/audio";
import { fit, hold, useEditor, useEditorT, useFrame } from "./context";

const WAVE = "rgb(255 255 255 / 0.32)";
const BPM = "#8fdcff";
const PLAYHEAD = "#fff";

/** The whole song: its waveform, where its tempo changes and the playhead. Clicked or dragged, it seeks. */
export function Overview() {
  const t = useEditorT();
  const { song, marks, state, start, end, playing, play, seek, gesture } = useEditor();
  const canvas = useRef<HTMLCanvasElement>(null);
  // the waveform and the tempo marks only change with the song, the tempo or the size
  const back = useRef<{ key: unknown[]; image: HTMLCanvasElement }>(undefined);
  const lead = state.doc.offset;

  useFrame((now) => {
    const fitted = fit(canvas.current);
    if (!fitted) return;
    const { ctx, W, H, dpr } = fitted;
    const x = (time: number) => ((time - start) / (end - start)) * W;
    const key = [W, H, song, marks, start, end, lead];
    if (!back.current || back.current.key.some((k, i) => k !== key[i])) {
      const image = Object.assign(document.createElement("canvas"), { width: W, height: H });
      const g = image.getContext("2d")!;
      const peaks = song?.peaks;
      if (peaks) {
        g.fillStyle = WAVE;
        const perPx = ((end - start) * PEAKS_PER_SECOND) / W;
        for (let px = 0; px < W; px++) {
          const from = Math.floor((start + lead) * PEAKS_PER_SECOND + px * perPx);
          let min = 0;
          let max = 0;
          for (let p = Math.max(0, from); p < Math.min(peaks.length / 2, from + perPx); p++) {
            min = Math.min(min, peaks[2 * p]!);
            max = Math.max(max, peaks[2 * p + 1]!);
          }
          g.fillRect(
            px,
            H / 2 - (max / 127) * (H / 2),
            1,
            Math.max(1, ((max - min) / 127) * (H / 2)),
          );
        }
      }
      g.fillStyle = BPM;
      g.font = `${10 * dpr}px Saira, sans-serif`;
      g.textBaseline = "top";
      for (const mark of marks) {
        g.fillRect(x(mark.sec), 0, dpr, H);
        g.fillText(String(Math.round(mark.bpm * 100) / 100), x(mark.sec) + 3 * dpr, 2 * dpr);
      }
      back.current = { key, image };
    }
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(back.current.image, 0, 0);
    ctx.fillStyle = PLAYHEAD;
    ctx.fillRect(x(now) - dpr, 0, 2 * dpr, H);
  });

  const at = (event: { clientX: number }) => {
    const box = canvas.current!.getBoundingClientRect();
    seek(start + ((event.clientX - box.left) / box.width) * (end - start));
  };

  return (
    <canvas
      ref={canvas}
      className="editor-overview"
      aria-label={t.overview}
      onPointerDown={(event) => {
        // dragging pauses the song, which plays again once let go
        const resume = () => playing && play(true);
        if (playing) play(false);
        at(event);
        hold(event, gesture, { move: at, end: resume, abort: resume });
      }}
    />
  );
}

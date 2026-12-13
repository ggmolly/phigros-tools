import { useEffect, useRef, useState } from "react";
import type { Files, KeptGif } from "../fancharts";
import type { Chart } from "./chart";
import type { Effects } from "./effects";
import type { HitSounds } from "./hit-sounds";
import type { Stage } from "./render";

// what a chart is drawn with besides its notes, for the chart player and the editor: the files it names, each once it
// loaded (one that can't be would stop every frame), and its shader passes

/** the stage of a chart's files at their urls, its hit sounds given to `sounds` */
export function useStage(files: Files | undefined, sounds: HitSounds) {
  const stage = useRef<Stage>({
    textures: new Map(),
    gifs: new Map(),
    videos: new Map(),
    x: 0,
    y: 0,
  });
  useEffect(() => {
    const textures: Stage["textures"] = new Map();
    const gifs: Stage["gifs"] = new Map();
    const videos: Stage["videos"] = new Map();
    Object.assign(stage.current, { textures, gifs, videos });
    for (const [name, url] of Object.entries(files?.textures ?? {})) {
      // a GIF's first frame, never the browser's animation of it
      if (/\.gif$/i.test(name) || /\.gif$/i.test(url)) {
        fetch(url)
          .then((res) => res.blob())
          .then((blob) => createImageBitmap(blob))
          .then((bitmap) => textures.set(name, bitmap))
          .catch(() => undefined);
        continue;
      }
      const image = new Image();
      image.onload = () => textures.set(name, image);
      image.src = url;
    }
    for (const [name, url] of Object.entries(files?.gifs ?? {})) {
      const sheet = new Image();
      sheet.src = `${url}.png`;
      Promise.all([
        fetch(`${url}.json`).then((res) => res.json() as Promise<KeptGif>),
        sheet.decode(),
      ])
        .then(([gif]) =>
          gifs.set(name, {
            ...gif,
            sheet,
            frameW: sheet.width / gif.columns,
            frameH: sheet.height / Math.ceil(gif.delays.length / gif.columns),
            total: gif.delays.reduce((sum, delay) => sum + delay, 0),
          }),
        )
        .catch(() => undefined);
    }
    for (const [name, url] of Object.entries(files?.videos ?? {})) {
      const video = document.createElement("video");
      Object.assign(video, { muted: true, playsInline: true, preload: "auto", src: url });
      videos.set(name, video);
    }
    sounds.use(files?.sounds ?? {});
    return () => {
      for (const video of videos.values()) {
        video.removeAttribute("src");
        video.load();
      }
    };
  }, [files, sounds]);
  return stage;
}

/**
 * the chart's shader passes over `background` (none in the dark), made only for a chart with some and a viewer who
 * doesn't ask for less motion unless `always`: the canvas then holds the background. a new chart of the same files
 * keeps the compiled shaders
 */
export function useEffects(
  chart: Chart,
  shaders: Record<string, string> | undefined,
  background: string | undefined,
  always = false,
) {
  const [effects, setEffects] = useState<Effects>();
  const wanted = !!chart.effects;
  const first = useRef(chart);
  first.current = chart;
  useEffect(() => {
    if (!wanted || (!always && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    let made: Effects | undefined;
    let live = true;
    import("./effects")
      .then(({ loadEffects }) => loadEffects(first.current, shaders ?? {}, background))
      .then((loaded) => {
        if (!loaded) return;
        if (!live) return loaded.dispose();
        made = loaded;
        setEffects(loaded);
      })
      .catch(() => undefined);
    return () => {
      live = false;
      made?.dispose();
      setEffects(undefined);
    };
  }, [wanted, shaders, background, always]);
  useEffect(() => effects?.use(chart), [effects, chart]);
  return effects;
}

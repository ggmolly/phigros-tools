import { LuaFactory } from "wasmoon";
import wasm from "wasmoon/dist/glue.wasm?url";
import game from "./game.lua?raw";
import prefabs from "./prefabs.lua?raw";
import unity from "./unity.lua?raw";

// game units in a CSS pixel: the game's screens are 1080 units high
export const UNITS = 2;
const SCREEN = 1080;
// how far a finger goes, in CSS pixels, before it drags instead of tapping
const SLACK = 8;

const factory = new LuaFactory(wasm);
const pen = document.createElement("canvas").getContext("2d")!;
pen.letterSpacing = "0px";

function measure(text: string, size: number, bold: boolean) {
  pen.font = `${bold ? 700 : 400} ${size}px Saira`;
  return pen.measureText(text).width;
}

// the site's pictures a case may show, whose sizes the Lua asks for
const pictures = new Map<string, HTMLImageElement>();
async function load(script: string) {
  const shown = script.match(/\/(?:covers|avatars)\/[\w.]+\.(?:avif|mp4)/g) ?? [];
  const urls = shown.map((url) => url.replace(/mp4$/, "avif")); // a clip is its picture
  await Promise.all(
    urls.map((url) => {
      const picture = new Image();
      picture.src = url;
      pictures.set(url, picture);
      return picture.decode();
    }),
  );
}
function extent(url: string, side: "width" | "height") {
  return pictures.get(url)?.[side === "width" ? "naturalWidth" : "naturalHeight"] ?? 0;
}

export interface Kit {
  name: string;
  source: string;
}

/** draws a case with the mod's own Lua in `host`, which takes its taps and drags, and copies it to `copy` */
export async function play(
  kit: Kit[],
  name: string,
  script: string,
  host: HTMLElement,
  copy: HTMLElement | null,
  fail: (error: Error) => void,
) {
  await Promise.all([
    document.fonts.load("400 16px Saira"),
    document.fonts.load("700 16px Saira"),
    load(script),
  ]);
  const lua = await factory.createEngine();
  for (const [key, value] of Object.entries({
    measure,
    extent,
    prompt: (hint: string, text: string) => window.prompt(hint, text) ?? undefined,
    PREFABS: prefabs,
  }))
    lua.global.set(key, value);
  await lua.doString(unity);
  const run = lua.global.get("run");
  run("game", game);
  for (const file of kit) run(file.name, file.source);
  const view: [number, number, number, number] | undefined = lua.global.get("start")(name, script);
  if (!view) {
    lua.global.close();
    return;
  }
  const [width, height, left, top] = view;
  const [frame, tap, touch] = ["frame", "tap", "touch"].map((fn) => lua.global.get(fn));
  const begun = performance.now();
  let next = 0;
  let from = [0, 0];
  const press = new AbortController();
  // what fails once the case runs stops it, or it would fail again each frame
  const guarded =
    <A extends unknown[]>(fn: (...args: A) => void) =>
    (...args: A) => {
      try {
        fn(...args);
      } catch (error) {
        cancelAnimationFrame(next);
        press.abort();
        fail(error as Error);
      }
    };
  const draw = guarded(() => {
    next = requestAnimationFrame(draw);
    const { bottom, top: above } = host.getBoundingClientRect();
    if (bottom < 0 || above > innerHeight) return;
    const svg: string | undefined = frame((performance.now() - begun) / 1000);
    if (!svg) return;
    const whole = `<svg viewBox="${left} ${top} ${width} ${height}" width="${width / UNITS}" height="${height / UNITS}" font-family="Saira" overflow="visible" role="img" aria-label="${name}">${svg}</svg>`;
    host.innerHTML = whole;
    if (copy) copy.innerHTML = whole;
  });
  const point = (phase: number) =>
    guarded((event: PointerEvent) => {
      if (phase === 1 && !event.buttons) return;
      if (phase === 0) host.setPointerCapture(event.pointerId);
      const box = host.getBoundingClientRect();
      const scale = height / box.height;
      const x = left + (event.clientX - box.left) * scale;
      const y = SCREEN - top - (event.clientY - box.top) * scale;
      // the svg is made again after this, so a click would miss what was pressed
      const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-tap]");
      const on = hit && host.contains(hit);
      touch(phase, x, y, !!on);
      if (phase === 0) from = [event.clientX, event.clientY];
      const gone = Math.hypot(event.clientX - from[0], event.clientY - from[1]);
      if (phase === 3 && on && gone <= SLACK) tap(Number(hit.getAttribute("data-tap")));
    });
  host.addEventListener("pointerdown", point(0), press);
  host.addEventListener("pointermove", point(1), press);
  host.addEventListener("pointerup", point(3), press);
  draw();
  return {
    size: [width, height] as const,
    stop() {
      cancelAnimationFrame(next);
      press.abort();
      lua.global.close();
    },
  };
}

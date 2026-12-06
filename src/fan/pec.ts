import { type RpeChart, type RpeLine, type RpeNote, tonumber } from "./rpe";

// PhiEditor's text chart (.pec) as the Re:PhiEdit chart rpe.ts converts, a port of the game's
// mods/fancharts/pec.lua with the units and rules Phira reads it by

const SPACE = /[ \t\n\v\f\r]+/;
const TYPES: Record<string, number> = { n1: 1, n2: 2, n3: 3, n4: 4 };
type Set = [channel: string, scale: number, shift: number];
// what a line command sets: PEC's canvas is 2048x1400 from its bottom left corner
const MOVE: Set[] = [
  ["moveXEvents", 1350 / 2048, -675],
  ["moveYEvents", 900 / 1400, -450],
];
const ROTATE: Set[] = [["rotateEvents", 1, 0]];
const ALPHA: Set[] = [["alphaEvents", 1, 0]];
const SETS: Record<string, Set[]> = {
  cp: MOVE,
  cd: ROTATE,
  ca: ALPHA,
  cv: [["speedEvents", (4.5 * 0.83175) / 5.85, 0]],
  cm: MOVE,
  cr: ROTATE,
  cf: ALPHA,
};
const LASTS = new Set(["cm", "cr", "cf"]); // these have an end beat, the others set their value at once

type Step = { n: number; from: number; to: number; value: number; ease: number };
type Event = NonNullable<NonNullable<NonNullable<RpeLine["eventLayers"]>[number]>[string]>[number];
type Beat = [number, number, number];
const beat = (b: number): Beat => [b, 0, 1];

// sorted by end then start as Phira does, an event starting inside the one before it waits for its end.
// `value` is what the channel holds before its first event (its first value when undefined)
function events(list: Step[], value?: number): Event[] {
  list.sort((a, b) => a.to - b.to || a.from - b.from || a.n - b.n);
  let last = Number.NEGATIVE_INFINITY;
  return list.map((e) => {
    const event = {
      startTime: beat(Math.max(e.from, last)),
      endTime: beat(e.to),
      start: value ?? e.value,
      end: e.value,
      easingType: e.ease,
    };
    last = e.to;
    value = e.value;
    return event;
  });
}

export function parse(text: string): RpeChart {
  const lines: (RpeLine & { steps: Record<string, Step[]>; notes: RpeNote[] })[] = [];
  const bpms: RpeChart["BPMList"] = [];
  let note: RpeNote | undefined;
  // line ids start at 0 and a chart may skip some
  const line = (id: number) => {
    for (let i = lines.length; i <= id; i++)
      lines[i] = {
        father: -1,
        Texture: "line.png",
        notes: [],
        steps: {
          moveXEvents: [],
          moveYEvents: [],
          rotateEvents: [],
          alphaEvents: [],
          speedEvents: [],
        },
      };
    return lines[id]!;
  };
  for (const l of text.split(/[\r\n]+/)) {
    const words = l.split(SPACE).filter(Boolean);
    // numbers where a word is one, as Lua reads them
    const t = words.map((w) => tonumber(w) ?? Number.NaN);
    const cmd = words[0]!;
    if (cmd === "bp") {
      bpms.push({ startTime: beat(t[1]!), bpm: t[2]! });
    } else if (TYPES[cmd]) {
      const i = cmd === "n2" ? 4 : 3; // a hold has its end beat before its x
      note = {
        type: TYPES[cmd]!,
        startTime: beat(t[2]!),
        endTime: beat(t[i - 1]!),
        positionX: (t[i]! * 675) / 1024,
        above: t[i + 1]!,
        isFake: t[i + 2],
        speed: 1,
      };
      line(t[1]!).notes.push(note);
    } else if (SETS[cmd]) {
      const steps = line(t[1]!).steps;
      const i = LASTS.has(cmd) ? 4 : 3;
      const ease = t[i + SETS[cmd]!.length]; // cf has none, and Phira reads 0 or an unknown one as linear
      SETS[cmd]!.forEach(([channel, scale, shift], k) => {
        const list = steps[channel]!;
        const value = t[i + k]! * scale + shift;
        list.push({
          n: list.length,
          from: t[2]!,
          to: t[i - 1]!,
          // Phira hides a line's notes at an alpha from -1 to -2, its other negative ones set what isn't converted
          value: channel === "alphaEvents" && value < 0 && Math.floor(-value) !== 1 ? 0 : value,
          ease: ease !== undefined && ease >= 1 && ease <= 29 ? ease : 1,
        });
      });
    }
    // the last note's speed, on its line or the next one
    const speed = /#[ \t\n\v\f\r]*([^ \t\n\v\f\r]+)/.exec(l)?.[1];
    if (speed !== undefined) note!.speed = tonumber(speed)!;
  }
  // Phira takes 150 ms off a PEC offset
  const offset = tonumber(/[-\d.]+/.exec(text)![0]);
  if (offset === undefined) throw new Error("This chart has no offset");
  return {
    BPMList: bpms,
    META: { offset: offset - 150 },
    judgeLineList: lines.map(({ steps, ...rest }) => ({
      ...rest,
      eventLayers: [
        Object.fromEntries(
          Object.entries(steps).map(([key, list]) => [
            key,
            events(list, key === "speedEvents" ? 0 : undefined),
          ]),
        ),
      ],
    })),
  };
}

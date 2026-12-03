import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import type { NoteType, RawChart } from "./chart";

// .phc charts, the lossless chart codec in ../chart-codec (codec.py, whose README describes the format). A port of
// it: every step and every float64 operation mirrors codec.py in the same order, and like there one path both codes
// and decodes. The decoded f32 values match the raw chart JSON exactly and the encoder writes codec.py's own bytes
// (scripts/build-chart-data.ts checks every chart both ways).

// ---------------------------------------------------------------- probability layout (codec.py's channels)
const CTX_SIZE = 65; // 6-bit magnitude tree (nodes 1..63) + sign
const MANT_SIZE = 64 * 4;
const CAP = 24;
const K = 4; // timed-list kinds: speed, move, rotate, alpha
const FLAG_K = 12;
const POS_CACHE = 32;

type Channel = [base: number, mant: number];
let size = 0;
const chan = (nctx: number): Channel => {
  const base = size;
  size += nctx * CTX_SIZE + MANT_SIZE;
  return [base, base + nctx * CTX_SIZE];
};
const range = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
const STRUCT = chan(1);
const RAW = chan(1);
const TJUMP = range(K, () => chan(1));
const DUR = range(K, () => chan(CAP));
const TRAW = range(K, () => chan(1));
const VJUMP = range(K, () => range(2, () => chan(CAP)));
const VAL = range(K, () => range(2, () => chan(4 * CAP * 2)));
const N_TYPE = chan(5);
const N_TIME = chan(CAP);
const N_POS = chan(CAP);
const N_HOLDI = chan(CAP);
const N_HOLDR = chan(1);
const N_SPEED = chan(2);
const N_FP = chan(CAP);
const S_FP = chan(1);
const FLAGS = size;
const NOTE_FLAGS = FLAGS + K * FLAG_K; // +0/1 integral hold time, +2/3 position cache hit, +8..39 cache index tree
const N_PROBS = FLAGS + K * FLAG_K + 40;

// ---------------------------------------------------------------- f32 helpers
const F32 = new Float32Array(1);
const U32 = new Uint32Array(F32.buffer);
function bitsToF64(bits: number) {
  U32[0] = bits;
  return F32[0]!;
}
/** Rounds to f32 (nearest even) and returns the bit pattern; non-finite or overflowing values give 0. */
function f64ToBits(x: number) {
  if (!Number.isFinite(x)) return 0;
  F32[0] = x;
  const bits = U32[0]!;
  return (bits & 0x7f800000) === 0x7f800000 ? 0 : bits;
}
/** The f32 bit pattern of a value to encode, which the coder can't hold when it isn't finite. */
function bits(x: number) {
  F32[0] = x;
  if (!Number.isFinite(F32[0])) throw new Error(`Not a f32: ${x}`);
  return U32[0]!;
}
/** f32 bits -> integer ordered like the float (distinct for -0 and 0). */
const ordf = (bits: number) => (bits < 0x80000000 ? bits : -1 - (bits - 0x80000000));
const unordf = (o: number) => (o >= 0 ? o : -1 - o + 0x80000000);
function bucket(r: number) {
  let x = Math.abs(r);
  let n = 0;
  while (x > 0) {
    n++;
    x = Math.floor(x / 2);
  }
  return n;
}

// ---------------------------------------------------------------- range coder (LZMA-style, 16-bit adaptive probabilities)
const PROB_ONE = 65536;
const PROB_MIN = 32;
const RATE_LIMIT = 30;
const TOP = 1 << 24;

/** Decodes the buffer it's given, encodes without one: each method then codes the value it's passed and returns it. */
class Coder {
  private pos = 0;
  private range = 0xffffffff;
  private code = 0;
  // the encoder's: low passes 32 bits on a carry, which the bytes held back (cache, then `held` - 1 of 0xff) take
  private low = 0;
  private cache = 0;
  private held = 1;
  private out: number[] = [];
  /** Probabilities of a 0 bit, then how many times each has been updated. */
  private probs = new Int32Array(2 * N_PROBS).fill(PROB_ONE / 2, 0, N_PROBS);
  readonly enc: boolean;

  constructor(private buf?: Uint8Array) {
    this.enc = !buf;
    if (buf) for (let i = 0; i < 5; i++) this.code = ((this.code << 8) | this.byte()) >>> 0;
  }

  private byte() {
    return this.buf![this.pos++] ?? 0;
  }

  private shift() {
    if (this.low < 0xff000000 || this.low >= 2 ** 32) {
      const carry = this.low >= 2 ** 32 ? 1 : 0;
      let byte = this.cache;
      do {
        this.out.push((byte + carry) & 0xff);
        byte = 0xff;
      } while (--this.held);
      this.cache = Math.floor(this.low / 2 ** 24) & 0xff;
    }
    this.held++;
    this.low = (this.low % 2 ** 24) * 256;
  }

  private normalize() {
    while (this.range < TOP) {
      this.range = (this.range << 8) >>> 0;
      if (this.enc) this.shift();
      else this.code = ((this.code << 8) | this.byte()) >>> 0;
    }
  }

  /** The encoded bytes. */
  finish() {
    for (let i = 0; i < 5; i++) this.shift();
    return this.out;
  }

  bit(i: number, bit = 0) {
    const probs = this.probs;
    let p = probs[i]!;
    const bound = (this.range >>> 16) * p;
    if (this.enc ? bit === 0 : this.code < bound) {
      this.range = bound;
      bit = 0;
    } else {
      if (this.enc) this.low += bound;
      else this.code -= bound;
      this.range -= bound;
      bit = 1;
    }
    this.normalize();
    const n = probs[N_PROBS + i]!;
    const d = bit === 0 ? PROB_ONE - p : -p;
    const step = Math.floor(Math.abs(d) / (n + 2));
    p = d >= 0 ? p + step : p - step;
    probs[i] = Math.min(Math.max(p, PROB_MIN), PROB_ONE - PROB_MIN);
    if (n < RATE_LIMIT) probs[N_PROBS + i] = n + 1;
    return bit;
  }

  direct(nbits: number, value = 0) {
    let out = 0;
    for (let k = nbits - 1; k >= 0; k--) {
      this.range = this.range >>> 1;
      let bit = 0;
      if (this.enc) {
        bit = Math.floor(value / 2 ** k) % 2;
        if (bit) this.low += this.range;
      } else if (this.code >= this.range) {
        this.code -= this.range;
        bit = 1;
      }
      out = out * 2 + bit;
      this.normalize();
    }
    return out;
  }

  /** A signed residual: magnitude bucket (6-bit tree), sign, 2 adaptive mantissa bits, then raw bits. */
  res([base, mant]: Channel, ctx: number, r = 0) {
    const c = base + ctx * CTX_SIZE;
    const mag = this.enc ? Math.abs(r) : 0;
    let b = bucket(mag);
    let node = 1;
    for (let k = 5; k >= 0; k--) node = node * 2 + this.bit(c + node, (b >> k) & 1);
    b = node - 64;
    if (b === 0) return 0;
    const neg = this.bit(c + 64, r < 0 ? 1 : 0);
    const rest = b - 1;
    const m = Math.max(0, mag - 2 ** rest);
    const top = rest >= 2 ? 2 : rest;
    const low = rest - top;
    let hi = 0;
    let mnode = 1;
    for (let k = top - 1; k >= 0; k--) {
      const bit = this.bit(mant + b * 4 + mnode, (Math.floor(m / 2 ** low) >> k) & 1);
      mnode = mnode * 2 + bit;
      hi = hi * 2 + bit;
    }
    const lo = low > 0 ? this.direct(low, m % 2 ** low) : 0;
    const v = 2 ** rest + hi * 2 ** low + lo;
    return neg ? -v : v;
  }

  int(v = 0) {
    return this.res(STRUCT, 0, v);
  }

  f32bits(v = 0) {
    return unordf(this.res(RAW, 0, ordf(v)));
  }
}

// ---------------------------------------------------------------- timed lists (speed + judge line events)
/** Lagrange extrapolation at t through the last order+1 knots, in float64 (codec.py's _predict). */
function predict(ht: Float64Array, hv: Float64Array, hn: number, t: number, order: number) {
  const n = order + 1;
  let s = 0;
  for (let j = hn - n; j < hn; j++) {
    let w = hv[j]!;
    for (let m = hn - n; m < hn; m++) {
      if (m === j) continue;
      if (ht[j] === ht[m]) return hv[hn - 1]!;
      w = w * ((t - ht[m]!) / (ht[j]! - ht[m]!));
    }
    s = s + w;
  }
  return s;
}

/** An event as f32 bits: its times, then start -> end as a -> b (a2 -> b2 with `shape`), or a speed with its floor in b. */
type Timed = {
  start: number;
  end: number;
  a: number;
  b: number;
  a2: number;
  b2: number;
  shape: number;
};
const timed = (): Timed => ({ start: 0, end: 0, a: 0, b: 0, a2: 0, b2: 0, shape: 0 });

/** Codes the list in place (codec.py's code_timed). */
function codeTimed(rc: Coder, kind: number, list: Timed[]) {
  const [tjump, dur, traw] = [TJUMP[kind]!, DUR[kind]!, TRAW[kind]!];
  const fl = FLAGS + kind * FLAG_K;
  let prevEnd = 0;
  let prevDur = 0;
  let tflag = 1;
  let dflag = 1;
  let shp = 0;
  let dctx = 0;
  const ht = [new Float64Array(4), new Float64Array(4)];
  const hv = [new Float64Array(4), new Float64Array(4)];
  const hn = [0, 0];
  const last = [new Float64Array(4), new Float64Array(4)];
  const vctx = [0, 0];
  const vsign = [0, 0];
  const jctx = [0, 0];
  const prevV = [0, 0];
  const vflag = [1, 1];
  const seen = [0, 0];
  const pr = new Float64Array(4);
  list.forEach((ev, i) => {
    // times
    if (i === 0) ev.start = unordf(rc.res(tjump, 0, ordf(ev.start)));
    else {
      tflag = rc.bit(fl + tflag, ev.start === prevEnd ? 1 : 0);
      ev.start = tflag
        ? prevEnd
        : unordf(ordf(prevEnd) + rc.res(tjump, 0, ordf(ev.start) - ordf(prevEnd)));
    }
    const ts = bitsToF64(ev.start);
    // a whole duration goes as its step from the previous one, any other end as raw bits
    const d = bitsToF64(ev.end) - ts;
    const whole = d === Math.floor(d) && d >= 0 && d < 4e9 && f64ToBits(ts + d) === ev.end;
    dflag = rc.bit(fl + 2 + dflag, whole ? 1 : 0);
    if (dflag) {
      const r = rc.res(dur, dctx, d - prevDur);
      dctx = Math.min(bucket(r), CAP - 1);
      prevDur += r;
      ev.end = f64ToBits(ts + prevDur);
    } else ev.end = unordf(ordf(ev.start) + rc.res(traw, 0, ordf(ev.end) - ordf(ev.start)));
    prevEnd = ev.end;
    const te = bitsToF64(ev.end);
    // shape: speed events with floorPosition; judge line events with start2/end2
    shp = rc.bit(fl + 4 + shp, ev.shape);
    ev.shape = shp;
    const nch = kind === 0 ? 1 : shp ? 2 : 1;
    for (let c = 0; c < nch; c++) {
      const [vjump, val] = [VJUMP[kind]![c]!, VAL[kind]![c]!];
      if (kind === 0) {
        const r = rc.res(val, vctx[0]!, ordf(ev.a) - ordf(prevV[0]!));
        ev.a = unordf(ordf(prevV[0]!) + r);
        vctx[0] = Math.min(bucket(r), CAP - 1);
        prevV[0] = ev.a;
        continue;
      }
      let va = c === 0 ? ev.a : ev.a2;
      let cont = 0;
      if (seen[c]) {
        cont = rc.bit(fl + 6 + c * 2 + vflag[c]!, va === prevV[c] ? 1 : 0);
        vflag[c] = cont;
      }
      if (cont) va = prevV[c]!;
      else {
        const r = rc.res(vjump, jctx[c]!, ordf(va) - ordf(prevV[c]!));
        va = unordf(ordf(prevV[c]!) + r);
        jctx[c] = Math.min(bucket(r), CAP - 1);
        hn[c] = 0;
      }
      seen[c] = 1;
      const kt = ht[c]!;
      const kv = hv[c]!;
      if (hn[c] === 0) {
        kt[0] = ts;
        kv[0] = bitsToF64(va);
        hn[c] = 1;
      }
      const k = hn[c]!;
      for (let o = 0; o < 4; o++)
        pr[o] = o < k ? (o > 0 ? predict(kt, kv, k, te, o) : kv[k - 1]!) : pr[o - 1]!;
      const errs = last[c]!;
      let best = 0;
      for (let o = 1; o < 4; o++) if (errs[o]! < errs[best]!) best = o;
      const pb = f64ToBits(pr[best]!);
      const ctx = (best * CAP + vctx[c]!) * 2 + vsign[c]!;
      const r = rc.res(val, ctx, ordf(c === 0 ? ev.b : ev.b2) - ordf(pb));
      const vb = unordf(ordf(pb) + r);
      vctx[c] = Math.min(bucket(r), CAP - 1);
      vsign[c] = r < 0 ? 1 : 0;
      for (let o = 0; o < 4; o++) errs[o] = Math.abs(ordf(vb) - ordf(f64ToBits(pr[o]!)));
      const y = bitsToF64(vb);
      if (!(te > kt[hn[c]! - 1]!)) {
        kt[0] = te;
        kv[0] = y;
        hn[c] = 1;
      } else {
        if (hn[c] === 4) {
          for (let m = 0; m < 3; m++) {
            kt[m] = kt[m + 1]!;
            kv[m] = kv[m + 1]!;
          }
          hn[c] = 3;
        }
        kt[hn[c]!] = te;
        kv[hn[c]!] = y;
        hn[c] = hn[c]! + 1;
      }
      prevV[c] = vb;
      if (c === 0) {
        ev.a = va;
        ev.b = vb;
      } else {
        ev.a2 = va;
        ev.b2 = vb;
      }
    }
  });
}

// ---------------------------------------------------------------- notes
/** The line's floor position at `tick`, integrating its speed events from t = 0 (codec.py's speed_floor). */
function speedFloor(sp: Timed[], bpm: number, tick: number) {
  const ns = sp.length;
  if (ns === 0) return 0;
  const t = (tick * 1.875) / bpm;
  let fp = 0;
  let prevS = 0;
  let prevV = 0;
  for (let i = 0; i < ns; i++) {
    const s = Math.max(0, (bitsToF64(sp[i]!.start) * 1.875) / bpm);
    if (i > 0) fp += (s - prevS) * prevV;
    const e = (bitsToF64(sp[i]!.end) * 1.875) / bpm;
    const v = bitsToF64(sp[i]!.a);
    if (e >= t || i === ns - 1) return fp + (t - s) * v;
    prevS = s;
    prevV = v;
  }
  return fp;
}

/** A note with its four floats as f32 bits. */
const MAX_COUNT = 1 << 24;

type Note = { type: number; time: number; pos: number; hold: number; speed: number; fp: number };
const note = (): Note => ({ type: 0, time: 0, pos: 0, hold: 0, speed: 0, fp: 0 });

/** Codes the notes in place (codec.py's code_notes). */
function codeNotes(rc: Coder, notes: Note[], sp: Timed[], bpm: number) {
  let prevType = 0;
  let prevTime = 0;
  let prevPos = 0;
  let prevHold = 0;
  const prevSpeed = [0, 0];
  let cTime = 0;
  let cPos = 0;
  let cHold = 0;
  let cFp = 0;
  const cache: number[] = [];
  let hit = 0;
  for (const q of notes) {
    q.type = prevType + rc.res(N_TYPE, Math.min(prevType, 4), q.type - prevType);
    prevType = q.type;
    if (q.type < 1 || q.type > 4) throw new Error("Broken .phc file");
    let r = rc.res(N_TIME, cTime, q.time - prevTime);
    q.time = prevTime + r;
    cTime = Math.min(bucket(r), CAP - 1);
    prevTime = q.time;
    // position: a hit in the move-to-front cache of recent positions, or a step from the previous one
    let idx = rc.enc ? cache.indexOf(q.pos) : -1;
    hit = cache.length ? rc.bit(NOTE_FLAGS + 2 + hit, idx < 0 ? 0 : 1) : 0;
    if (hit) {
      let node = 1;
      for (let k = 4; k >= 0; k--)
        node = node * 2 + rc.bit(NOTE_FLAGS + 8 + node - 1, (idx >> k) & 1);
      idx = node - 32;
      q.pos = cache[idx]!;
      cache.splice(idx, 1);
    } else {
      r = rc.res(N_POS, cPos, ordf(q.pos) - ordf(prevPos));
      q.pos = unordf(ordf(prevPos) + r);
      cPos = Math.min(bucket(r), CAP - 1);
      if (cache.length === POS_CACHE) cache.pop();
    }
    cache.unshift(q.pos);
    prevPos = q.pos;
    // hold time: integral ticks (holds relative to the previous hold), else raw bits
    const isHold = q.type === 3 ? 1 : 0;
    const ticks = bitsToF64(q.hold);
    const whole = ticks === Math.floor(ticks) && ticks < 4e9 && q.hold < 0x80000000;
    if (rc.bit(NOTE_FLAGS + isHold, whole ? 1 : 0)) {
      const base = isHold ? prevHold : 0;
      r = rc.res(N_HOLDI, isHold ? cHold : CAP - 1, ticks - base);
      if (isHold) {
        cHold = Math.min(bucket(r), CAP - 2);
        prevHold = base + r;
      }
      q.hold = f64ToBits(base + r);
    } else q.hold = unordf(rc.res(N_HOLDR, 0, ordf(q.hold)));
    r = rc.res(N_SPEED, isHold, ordf(q.speed) - ordf(prevSpeed[isHold]!));
    q.speed = unordf(ordf(prevSpeed[isHold]!) + r);
    prevSpeed[isHold] = q.speed;
    const pb = f64ToBits(speedFloor(sp, bpm, q.time));
    r = rc.res(N_FP, cFp, ordf(q.fp) - ordf(pb));
    q.fp = unordf(ordf(pb) + r);
    cFp = Math.min(bucket(r), CAP - 1);
  }
}

// ---------------------------------------------------------------- container
function readVarint(buf: Uint8Array, at: number): [number, number] {
  let n = 0;
  let scale = 1;
  for (;;) {
    if (at >= buf.length) throw new Error("Broken .phc file");
    const b = buf[at++]!;
    n += (b & 0x7f) * scale;
    scale *= 128;
    if (b < 0x80) return [n, at];
  }
}

function varint(n: number) {
  const out: number[] = [];
  for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) | 0x80);
  return [...out, n];
}

const EVENT_KEYS = [
  "judgeLineMoveEvents",
  "judgeLineRotateEvents",
  "judgeLineDisappearEvents",
] as const;

type RawLine = RawChart["judgeLineList"][number];
/** The note counts some charts carry, at their top and on each line. */
type Counted = { numOfNotes?: number; numOfNotesAbove?: number; numOfNotesBelow?: number };
type Head = { shape: number; counts: number[]; bpm: number; sizes: number[] };
type Body = { sp: Timed[]; notes: Note[][]; events: Timed[][] };
/** A chart as the coder walks it: `shape` 1 with a note count, 2 with an empty blockAreaList. */
type Model = {
  version: number;
  shape: number;
  notes: number;
  offset: number;
  heads: Head[];
  lines: Body[];
};

/** Codes the model, which it fills when decoding (codec.py's code_header, code_lines and code_body). */
function code(rc: Coder, m: Model) {
  // lines and list items in all, past MAX_COUNT a file is broken (phc.c's count)
  let items = 0;
  const count = (n: number) => {
    const v = rc.int(n);
    items += v;
    if (v < 0 || items > MAX_COUNT) throw new Error("Broken .phc file");
    return v;
  };
  m.version = rc.int(m.version);
  m.shape = rc.int(m.shape);
  if (m.shape === 1) m.notes = rc.int(m.notes);
  m.offset = rc.f32bits(m.offset);
  const lines = count(m.heads.length);
  for (let j = 0; j < lines; j++) {
    m.heads[j] ??= { shape: 0, counts: [0, 0, 0], bpm: 0, sizes: [0, 0, 0, 0, 0, 0] };
    const h = m.heads[j]!;
    h.shape = rc.int(h.shape);
    if (h.shape === 1) h.counts = h.counts.map((n) => rc.int(n));
    h.bpm = rc.f32bits(h.bpm);
    h.sizes = h.sizes.map(count);
  }
  m.heads.forEach((h, j) => {
    const [ns, na, nb, ...ne] = h.sizes as [number, number, number, ...number[]];
    m.lines[j] ??= {
      sp: range(ns, timed),
      notes: [range(na, note), range(nb, note)],
      events: ne.map((n) => range(n, timed)),
    };
    const l = m.lines[j]!;
    codeTimed(rc, 0, l.sp);
    const bpm = bitsToF64(h.bpm);
    // the rare speed floor positions, predicted from the integrated speed at the event's start
    for (const e of l.sp) {
      if (!e.shape) continue;
      const pb = f64ToBits(speedFloor(l.sp, bpm, bitsToF64(e.start)));
      e.b = unordf(ordf(pb) + rc.res(S_FP, 0, ordf(e.b) - ordf(pb)));
    }
    for (const notes of l.notes) codeNotes(rc, notes, l.sp, bpm);
    l.events.forEach((list, kind) => {
      codeTimed(rc, kind + 1, list);
    });
  });
}

/**
 * Decodes a .phc file into the chart's JSON structure (every value exactly as in the raw file, as f32). Modes 2 and 4
 * carry a patch that only restores how some numbers were written in the raw text; the values don't need it.
 */
export function decodePhc(data: Uint8Array): RawChart {
  const mode = data[0];
  // the chart without its block areas, then the raw text of its ',"blockAreaList":[...]}' deflated
  if (mode === 5) {
    const [length, at] = readVarint(data, 1);
    if (!length || data[at] === 5) throw new Error("Broken .phc file");
    const [, tail] = readVarint(data, at + length);
    const text = strFromU8(inflateSync(data.subarray(tail)));
    // as f32, like every other value of the chart
    const blocks = JSON.parse(`{${text.slice(1)}`, (_, v) =>
      typeof v === "number" ? Math.fround(v) : v,
    );
    return { ...decodePhc(data.subarray(at, at + length)), ...blocks };
  }
  let payload: Uint8Array;
  if (mode === 1 || mode === 3) payload = data.subarray(1);
  else if (mode === 2 || mode === 4) {
    const [length, at] = readVarint(data, 1);
    payload = data.subarray(at, at + length);
  } else throw new Error(`Unsupported .phc mode ${mode}`);
  const m: Model = { version: 0, shape: 0, notes: 0, offset: 0, heads: [], lines: [] };
  code(new Coder(payload), m);
  const f = bitsToF64;
  const times = (e: Timed) => ({ startTime: f(e.start), endTime: f(e.end) });
  const notes = (list: Note[]) =>
    list.map((q) => ({
      type: q.type as NoteType,
      time: q.time,
      positionX: f(q.pos),
      holdTime: f(q.hold),
      speed: f(q.speed),
      floorPosition: f(q.fp),
    }));
  const judgeLineList = m.heads.map(({ shape, counts, bpm }, j) => {
    const l = m.lines[j]!;
    const line = {
      ...(shape === 1
        ? { numOfNotes: counts[0], numOfNotesAbove: counts[1], numOfNotesBelow: counts[2] }
        : {}),
      bpm: f(bpm),
      notesAbove: notes(l.notes[0]!),
      notesBelow: notes(l.notes[1]!),
      speedEvents: l.sp.map((e) => ({
        ...times(e),
        value: f(e.a),
        ...(e.shape ? { floorPosition: f(e.b) } : {}),
      })),
    } as RawLine;
    EVENT_KEYS.forEach((key, kind) => {
      line[key] = l.events[kind]!.map((e) => ({
        ...times(e),
        start: f(e.a),
        end: f(e.b),
        ...(e.shape ? { start2: f(e.a2), end2: f(e.b2) } : {}),
      }));
    });
    return line;
  });
  return {
    formatVersion: m.version,
    offset: f(m.offset),
    ...(m.shape === 1 ? { numOfNotes: m.notes } : {}),
    judgeLineList,
    ...(m.shape === 2 ? { blockAreaList: [] } : {}),
  } as RawChart;
}

/**
 * Encodes a chart as a .phc file, its values rounded to f32: mode 1, or mode 5 around it when the chart has block
 * areas. What a chart carries beyond its values (note counts, speed floor positions, start2/end2) is kept.
 */
export function encodePhc(raw: RawChart): Uint8Array {
  if (raw.blockAreaList?.length) {
    const { blockAreaList, ...chart } = raw;
    const inner = encodePhc(chart);
    const tail = strToU8(`,"blockAreaList":${JSON.stringify(blockAreaList)}}`);
    const packed = deflateSync(tail, { level: 9 });
    return new Uint8Array([
      5,
      ...varint(inner.length),
      ...inner,
      ...varint(tail.length),
      ...packed,
    ]);
  }
  const m: Model = {
    version: raw.formatVersion,
    shape: "numOfNotes" in raw ? 1 : raw.blockAreaList ? 2 : 0,
    notes: (raw as Counted).numOfNotes ?? 0,
    offset: bits(raw.offset),
    heads: [],
    lines: [],
  };
  for (const line of raw.judgeLineList as (RawLine & Counted)[]) {
    const body: Body = {
      sp: line.speedEvents.map(
        (e: RawLine["speedEvents"][number] & { floorPosition?: number }) => ({
          ...timed(),
          start: bits(e.startTime),
          end: bits(e.endTime),
          a: bits(e.value),
          b: bits(e.floorPosition ?? 0),
          shape: "floorPosition" in e ? 1 : 0,
        }),
      ),
      notes: [line.notesAbove, line.notesBelow].map((list) =>
        list.map((q) => ({
          type: q.type,
          time: q.time,
          pos: bits(q.positionX),
          hold: bits(q.holdTime),
          speed: bits(q.speed),
          fp: bits(q.floorPosition),
        })),
      ),
      events: EVENT_KEYS.map((key) =>
        line[key].map((e) => ({
          start: bits(e.startTime),
          end: bits(e.endTime),
          a: bits(e.start),
          b: bits(e.end),
          a2: bits(e.start2 ?? 0),
          b2: bits(e.end2 ?? 0),
          shape: "start2" in e ? 1 : 0,
        })),
      ),
    };
    m.heads.push({
      shape: "numOfNotes" in line ? 1 : 0,
      counts: [line.numOfNotes ?? 0, line.numOfNotesAbove ?? 0, line.numOfNotesBelow ?? 0],
      bpm: bits(line.bpm),
      sizes: [body.sp.length, ...[...body.notes, ...body.events].map((list) => list.length)],
    });
    m.lines.push(body);
  }
  const rc = new Coder();
  code(rc, m);
  return new Uint8Array([1, ...rc.finish()]);
}

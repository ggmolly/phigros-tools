import { mkdirSync } from "node:fs";
import { readdir, rename, stat, unlink, utimes } from "node:fs/promises";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { Fragment } from "react";
import type { Sharp } from "sharp";
import { CARDS } from "../../src/plays";
import { DAY, HOUR } from "../cache";
import { log } from "../log";
import type { Size } from "./draw";

// art draws the cards (art/src/main.zig): this turns their elements into the tree it reads
const URL = process.env.ART_URL ?? "http://localhost:8099";
const IMAGES = process.env.ART_IMAGES ?? "./data/art";
mkdirSync(IMAGES, { recursive: true });

interface Node {
  style?: CSSProperties;
  text?: string;
  image?: string;
  icon?: { viewBox: number[]; paths: object[] };
  children?: Node[];
}
type Props = Record<string, unknown> & { style?: CSSProperties; children?: ReactNode };

// images are made in 8 lanes: an open AVIF takes 14 MB, a card may show 30
const lanes = new Array<Promise<unknown>>(8).fill(Promise.resolve());
let lane = 0;
const making = new Map<string, Promise<void>>();

/**
 * the name of the file art reads an image from, which `make` gives the first time. `from` says all of what it's made
 * from: it's made again when that changes, or once no card showed it for a day
 */
export async function imageFile(from: string, make: () => Sharp | Promise<Sharp>) {
  const name = Bun.hash(from).toString(36);
  const now = new Date();
  await utimes(`${IMAGES}/${name}`, now, now).catch(
    () => making.get(name) ?? makeImage(name, make),
  );
  return name;
}

function makeImage(name: string, make: () => Sharp | Promise<Sharp>) {
  const at = lane++ % lanes.length;
  const made = lanes[at]!.then(async () => writeImage(name, await make())).finally(() =>
    making.delete(name),
  );
  making.set(name, made);
  // one that fails doesn't stop those after it
  lanes[at] = made.catch(() => undefined);
  return made;
}

// its width and height then its pixels, premultiplied as art mixes them
async function writeImage(name: string, image: Sharp) {
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]!;
    if (alpha < 255) for (let k = i; k < i + 3; k++) data[k] = Math.round((data[k]! * alpha) / 255);
  }
  const part = `${IMAGES}/${name}.${crypto.randomUUID()}`;
  await Bun.write(part, [new Uint32Array([info.width, info.height]), new Uint8Array(data)]);
  await rename(part, `${IMAGES}/${name}`);
}

async function forgetImages() {
  for (const name of await readdir(IMAGES)) {
    const file = `${IMAGES}/${name}`;
    if ((await stat(file)).mtimeMs < Date.now() - DAY) await unlink(file);
  }
}
const forget = () => forgetImages().catch((error) => log.error("art.failed", { error }));
setInterval(forget, HOUR).unref();

// what an element shows once its components are called: elements of tags, and the texts between them
async function flat(node: ReactNode): Promise<(ReactElement<Props> | string)[]> {
  if (node === null || node === undefined || typeof node === "boolean") return [];
  if (typeof node !== "object") return [String(node)];
  if (Symbol.iterator in node) {
    const all = (await Promise.all([...(node as Iterable<ReactNode>)].map(flat))).flat();
    return all.reduce<typeof all>((list, one) => {
      const last = list.length - 1;
      if (typeof one === "string" && typeof list[last] === "string") list[last] += one;
      else list.push(one);
      return list;
    }, []);
  }
  const element = node as ReactElement<Props>;
  if (element.type === Fragment) return flat(element.props.children);
  if (typeof element.type === "function")
    return flat(await (element.type as (props: Props) => ReactNode)(element.props));
  return [element];
}

async function iconOf({ viewBox, children, fill, stroke, strokeWidth, strokeLinecap }: Props) {
  const around = { fill: fill ?? "#000", stroke, strokeWidth, strokeLinecap };
  return {
    viewBox: String(viewBox).split(" ").map(Number),
    paths: (await flat(children)).map((path) => {
      const line: Props = { ...around, ...(path as ReactElement<Props>).props };
      const drawn = (colour: unknown) => (colour === "none" ? undefined : colour);
      return {
        d: line.d,
        fill: drawn(line.fill),
        stroke: drawn(line.stroke),
        strokeWidth: line.strokeWidth,
        round: line.strokeLinecap === "round",
      };
    }),
  };
}

async function treeOf(part: ReactElement<Props> | string): Promise<Node> {
  if (typeof part === "string") return { text: part };
  const { type, props } = part;
  const { width, height, src } = props as { width?: number; height?: number; src?: string };
  const style = { width, height, ...props.style };
  if (type === "img") return { style, image: src };
  if (type === "svg") return { style, icon: await iconOf(props) };
  if (type !== "div" && type !== "span") throw new Error(`art doesn't draw <${type}>`);
  const inside = await flat(props.children);
  if (inside.length === 1 && typeof inside[0] === "string" && style.display !== "flex")
    return { style, text: inside[0] };
  if (
    inside.length > 1 &&
    style.display !== "flex" &&
    inside.some((one) => typeof one === "string" || one.type === "span")
  )
    throw new Error(
      `texts side by side need a flex box: ${inside.map((one) => (typeof one === "string" ? one : `<${one.type}>`)).join(" ")}`,
    );
  return { style, children: await Promise.all(inside.map(treeOf)) };
}

/** the card as a PNG */
export async function render(card: ReactElement, size: Size = CARDS.replay) {
  const body = JSON.stringify({ ...size, card: await treeOf((await flat(card))[0]!) });
  const response = await fetch(`${URL}/draw`, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`art answered ${response.status}: ${await response.text()}`);
  return Buffer.from(await response.arrayBuffer());
}

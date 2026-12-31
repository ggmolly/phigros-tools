import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import { type Block, everyMod, type Listing, type Media, type Mod } from "../src/mods";
import { topics } from "../src/topics";
import { verifySignature } from "./auth";
import { config } from "./config";
import { MODS_DIR } from "./files";
import { log } from "./log";
import { shown } from "./media";
import { announce } from "./queue";
import { parse } from "./readme";

// follows the mods of the signed registry.txt on GitHub into index.json and <repo>/readme.json
// the game trusts the registry's reviewed releases and the authors' signatures, never this listing
const [ASSET_CAP, UNPACKED_CAP] = [32 * 1024 * 1024, 64 * 1024 * 1024]; // as the game refuses bigger ones
const MEDIA_CAP = 64 * 1024 * 1024;
const DOMAIN = "phigros++ mod v1\0"; // what mod/scripts/mod.mjs signs under
const AGENT = "phigros.tools";
const WIDTH = 854;
const MEDIA_MAX = 8; // media of a README, the others aren't shown
const TEXT_MAX = 12000; // characters of a README
// where a README's media may come from: its own repo and what GitHub hosts for it, so the server fetches nothing else
const HOSTS =
  /^https:\/\/(raw\.githubusercontent\.com|user-images\.githubusercontent\.com|github\.com\/user-attachments\/assets|github\.com\/[\w.-]+\/[\w.-]+\/raw)\//;

interface Release {
  tag_name: string;
  published_at: string;
  assets: { name: string; browser_download_url: string }[];
}
interface Repo {
  name: string;
  description: string | null;
  default_branch: string;
  stargazers_count: number;
  owner: { login: string };
  // the repository a fork comes from
  source?: { owner: { login: string } };
}

// GitHub's last answer per address with its etag: a 304 to an etag request doesn't count against the hourly
// limit, but only when asked with a token
const answers = new Map<string, { etag: string; body: string }>();

export async function github(
  path: string,
  accept = "application/vnd.github+json",
): Promise<string> {
  const known = answers.get(path);
  const response = await fetch(`https://api.github.com/repos/${path}`, {
    headers: {
      Accept: accept,
      "User-Agent": AGENT,
      ...(known && { "If-None-Match": known.etag }),
      ...(config.github_token && { Authorization: `Bearer ${config.github_token}` }),
    },
  });
  if (known && response.status === 304) return known.body;
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
  const body = await response.text();
  const etag = response.headers.get("etag");
  if (etag) answers.set(path, { etag, body });
  return body;
}

export function replaceFile(file: string, data: string | Uint8Array) {
  writeFileSync(`${file}.new`, data);
  renameSync(`${file}.new`, file);
}

export async function download(url: string, cap: number) {
  const response = await fetch(url, { headers: { "User-Agent": AGENT } });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  if (Number(response.headers.get("content-length") ?? 0) > cap)
    throw new Error(`${url} is too big`);
  const data = new Uint8Array(await response.arrayBuffer());
  if (data.length > cap) throw new Error(`${url} is too big`);
  return {
    data,
    type: (response.headers.get("content-type") ?? "").split(";")[0]!,
    etag: response.headers.get("etag") ?? undefined,
  };
}

// a release reviewed for the catalog (mod/scripts/review.sh), the hash of its files in hex
interface Reviewed {
  repo: string;
  version: string;
  hash: string;
}

function registry() {
  const authors = new Map<string, Buffer>();
  const reviewed: Reviewed[] = [];
  const file = `${MODS_DIR}/registry.txt`;
  for (const line of existsSync(file) ? readFileSync(file, "utf8").split("\n") : []) {
    const [author, key] = line.split(":");
    if (key) authors.set(author!, Buffer.from(key, "hex"));
    else if (line.includes("/")) {
      const [repo, version, hash] = line.split(" ");
      reviewed.push({ repo: repo!, version: version!, hash: hash! });
    }
  }
  return { authors, reviewed };
}

const sha512 = (data: Uint8Array | string) => createHash("sha512").update(data);

// the files of an asset, without the folder holding them all when there's one, as the game installs them
function unpack(file: string, data: Uint8Array): [path: string, data: Uint8Array][] {
  if (file === "mod.lua") return [["init.lua", data]];
  let size = 0;
  const files = unzipSync(data, {
    filter: ({ name, originalSize }) => {
      size += originalSize;
      return !name.endsWith("/") && size <= UNPACKED_CAP;
    },
  });
  return Object.entries(files).map(([path, content]) => [
    files["init.lua"] ? path : path.slice(path.indexOf("/") + 1),
    content,
  ]);
}

// the hash a review names, of what sha512sum says of each file (mod/scripts/review.sh)
function digest(files: [path: string, data: Uint8Array][]) {
  const lines = files
    .toSorted(([a], [b]) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
    .map(([path, data]) => `${sha512(data).digest("hex")}  ${path}\n`);
  return sha512(lines.join("")).digest("hex");
}

// null when a hook() call isn't written with a literal class and method name
function hooksOf(files: [path: string, data: Uint8Array][]): string[] | null {
  const sources = files.filter(([path]) => path.endsWith(".lua")).map(([, data]) => data);
  const hooks = new Set<string>();
  for (const source of sources.map((lua) => strFromU8(lua))) {
    const read = [...source.matchAll(/\bhook\s*\(\s*([\w.]+)\s*,\s*"(\w+)"/g)];
    if (read.length !== (source.match(/\bhook\s*\(/g)?.length ?? 0)) return null;
    for (const [, target, method] of read) hooks.add(`${target!.split(".").pop()}.${method}`);
  }
  return [...hooks].sort();
}

// the version of Phigros++ a mod.json asks, as the game reads it (samuelle.asks)
function needsOf(files: [path: string, data: Uint8Array][]): string | undefined {
  const manifest = files.find(([path]) => path === "mod.json");
  const needs = manifest && JSON.parse(strFromU8(manifest[1])).needs;
  if (needs !== undefined && !/^\d+\.\d+\.\d+$/.test(needs))
    throw new Error("its mod.json needs an unusable version of Phigros++");
  return needs;
}

// an asset which isn't the one reviewed, or its author didn't sign for this repo and tag, is never listed
async function release({ repo, version, hash }: Reviewed, key: Buffer, { assets }: Release) {
  const asset =
    assets.find(({ name }) => name === "mod.zip") ?? assets.find(({ name }) => name === "mod.lua");
  const sig = assets.find(({ name }) => name === `${asset?.name}.sig`);
  if (!asset || !sig) throw new Error("its release has no mod.zip or mod.lua with its .sig");
  const [{ data }, { data: signed }] = await Promise.all([
    download(asset.browser_download_url, ASSET_CAP),
    download(sig.browser_download_url, 96),
  ]);
  const files = unpack(asset.name, data);
  if (digest(files) !== hash) throw new Error("its release isn't the one reviewed");
  const message = Buffer.concat([
    Buffer.from(`${DOMAIN}${repo}\0${version}\0`),
    sha512(data).digest(),
  ]);
  if (
    signed.length !== 96 ||
    !key.equals(signed.subarray(0, 32)) ||
    !verifySignature(key, message, signed.subarray(32))
  )
    throw new Error("its release isn't signed by its author's key");
  return {
    file: asset.name as Mod["file"],
    size: data.length,
    hooks: hooksOf(files),
    needs: needsOf(files),
  };
}

// a poster, plus a short muted clip for a video or GIF. nothing without ffmpeg
async function media(repo: string, src: string): Promise<Media | undefined> {
  const { data, type, etag } = await download(src, MEDIA_CAP);
  const made = await shown(`${MODS_DIR}/${repo}`, data, type, WIDTH);
  return (
    made && {
      ...made,
      kind: "media",
      src,
      etag,
      poster: `${repo}/${made.poster}`,
      small: made.small && `${repo}/${made.small}`,
      clip: made.clip && `${repo}/${made.clip}`,
    }
  );
}

// only the address's etag is asked, and an address that doesn't answer counts as unchanged
const same = (known: Media) =>
  fetch(known.src, { method: "HEAD", headers: { "User-Agent": AGENT } }).then(
    (response) => !response.ok || response.headers.get("etag") === known.etag,
    () => true,
  );

let changed = false;

// a file of the catalog is only written, and the site told, when its text changed
function store(file: string, text: string) {
  if (existsSync(file) && readFileSync(file, "utf8") === text) return;
  replaceFile(file, text);
  changed = true;
}

// a medium is made again only when it changed
async function document(repo: string, readme: string, branch: string): Promise<Block[]> {
  const file = `${MODS_DIR}/${repo}/readme.json`;
  const old: Block[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
  const blocks: Block[] = [];
  let shown = 0;
  const drafts = parse(
    readme.slice(0, TEXT_MAX),
    `https://raw.githubusercontent.com/${repo}/${branch}/`,
    `https://github.com/${repo}/blob/${branch}/`,
    HOSTS,
  );
  for (const draft of drafts) {
    if (draft.kind !== "media") blocks.push(draft);
    else if (shown++ < MEDIA_MAX) {
      const { src } = draft;
      const known = old.find(
        (block): block is Media => block.kind === "media" && block.src === src,
      );
      // one that can't be read keeps what was made of it, or is left out and tried again next time
      const made =
        known && (await same(known))
          ? known
          : ((await media(repo, src).catch((error) =>
              log.warn("mods.media.failed", { repo, src, error }),
            )) ?? known);
      if (made) blocks.push(made);
    }
  }
  mkdirSync(`${MODS_DIR}/${repo}`, { recursive: true });
  store(file, JSON.stringify(blocks));
  return blocks;
}

const textOf = (block: Block) =>
  "spans" in block ? block.spans.map((span) => span.text).join("") : "";

// the asset is only fetched again for a new tag
async function refresh(reviewed: Reviewed, key: Buffer, old?: Mod): Promise<Mod> {
  const { repo, version } = reviewed;
  const [info, current, readme] = await Promise.all([
    github(repo).then((body) => JSON.parse(body) as Repo),
    github(`${repo}/releases/tags/${version}`).then((body) => JSON.parse(body) as Release),
    github(`${repo}/readme`, "application/vnd.github.raw+json"),
  ]);
  const asset = version === old?.version ? old : await release(reviewed, key, current);
  const blocks = await document(repo, readme, info.default_branch);
  // the README's title when it has one (a repository's name is rarely how its mod is called), and its text up to
  // its next heading
  const [first, ...rest] = blocks;
  const title = first?.kind === "heading" && first.level === 1;
  const body = title ? rest : blocks;
  const end = body.findIndex((block) => block.kind === "heading");
  const intro = (end < 0 ? body : body.slice(0, end)).map(textOf).filter(Boolean);
  const shown = blocks.find((block): block is Media => block.kind === "media");
  return {
    repo,
    name: (title && textOf(first)) || info.name,
    author: [info.source, info].flatMap((from) => from?.owner.login ?? []).join(", "),
    description: intro.join("\n\n").slice(0, 600) || (info.description ?? ""),
    version,
    file: asset.file,
    size: asset.size,
    stars: info.stargazers_count,
    updated: current.published_at,
    poster: shown?.poster,
    clip: shown?.clip,
    hooks: asset.hooks,
    needs: asset.needs,
  };
}

const INDEX = `${MODS_DIR}/index.json`;

let listed: { at: number; mods: Mod[] } | undefined;

// read again once the worker rewrites it
export function listedMods(): Mod[] {
  const at = statSync(INDEX, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  if (listed?.at !== at)
    listed = { at, mods: at ? everyMod(JSON.parse(readFileSync(INDEX, "utf8"))) : [] };
  return listed.mods;
}

// a mod that can't be read keeps what was known of it, a new one stays unlisted
export async function refreshMods() {
  const { authors, reviewed } = registry();
  const old = listedMods();
  const mods: Mod[] = [];
  changed = false;
  for (const mod of reviewed) {
    const { repo } = mod;
    const known = old.find((mod) => mod.repo === repo);
    try {
      mods.push(await refresh(mod, authors.get(repo.split("/")[0]!)!, known));
    } catch (error) {
      log.warn("mods.refresh.failed", { repo, error });
      if (known) mods.push(known);
    }
  }
  mods.sort((a, b) => b.stars - a.stars);
  mkdirSync(MODS_DIR, { recursive: true });
  const listing: Listing = {
    mods: mods.filter((mod) => !mod.needs),
    needing: mods.filter((mod) => mod.needs),
  };
  store(INDEX, JSON.stringify(listing));
  if (changed) await announce(topics.mods);
}

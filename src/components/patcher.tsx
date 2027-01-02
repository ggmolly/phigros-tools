import {
  ArrowDown,
  ButtonLink,
  FileUpload,
  LongTable,
  Panel,
  PanelBody,
  PanelFold,
  PanelToggle,
  Segment,
  Segments,
  Spinner,
  TableCell,
  TableRow,
  Upload,
} from "judgeline";
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { useFormat, useT } from "../i18n";
import type { Bytes, Report, Tell } from "../ipa";
import { opened } from "../release";
import { Note, Scroll, TableHead } from "./primitives";

interface Pack {
  data: Bytes;
  version: string;
  games: string[];
  // the Discord SDK it goes with, checked by ipa.ts
  sdk?: Bytes;
}
interface Run {
  file: File;
  report: Partial<Report>;
  log: { at: number; line: string }[];
  error?: string;
  url?: string;
}

const hex = (n: number) => `0x${n.toString(16)}`;

// draws the ++ tab like mod/scripts/patch_apk.py does on the android icon
async function icon(artwork: Bytes, size: number): Promise<Bytes> {
  const canvas = new OffscreenCanvas(size, size);
  const context = canvas.getContext("2d")!;
  const resized = { resizeWidth: size, resizeHeight: size, resizeQuality: "high" } as const;
  context.drawImage(await createImageBitmap(new Blob([artwork]), resized), 0, 0);
  // the tab in its own units: 60 wide, 40 high, leaning 12, a + at x 23 and 42, over a shadow
  const k = (0.52 * size) / 60;
  const [x, y] = [0.94 * size - 60 * k, 0.94 * size - 40 * k];
  for (const [shift, color] of [
    [0.02 * size, "rgb(0 0 0 / 0.5)"],
    [0, "#f4f2f6"],
  ] as const) {
    context.fillStyle = color;
    context.beginPath();
    for (const [px, py] of [
      [12, 0],
      [60, 0],
      [48, 40],
      [0, 40],
    ])
      context.lineTo(x + shift + px * k, y + shift + py * k);
    context.fill();
  }
  context.fillStyle = "#0d0a0e";
  for (const plus of [23, 42]) {
    context.fillRect(x + (plus - 8) * k, y + 17.5 * k, 16 * k, 5 * k);
    context.fillRect(x + (plus - 2.5) * k, y + 12 * k, 5 * k, 16 * k);
  }
  return new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
}

function Facts({ rows }: { rows: [name: string, value: ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1 wrap-anywhere font-mono text-xs @max-xl:grid-cols-1 @max-xl:gap-y-0">
      {rows.map(
        ([name, value]) =>
          value && (
            <Fragment key={name}>
              <dt className="text-dim">{name}</dt>
              <dd className="@max-xl:mb-1.5">{value}</dd>
            </Fragment>
          ),
      )}
    </dl>
  );
}

function Table({ name, rows }: { name: string; rows: (string | number)[][] }) {
  const [head, ...body] = rows;
  // biome-ignore-start lint/suspicious/noArrayIndexKey: the rows never reorder.
  return (
    <Scroll aria-label={name} className="max-h-68 bg-black/30">
      <LongTable className="border-spacing-y-px whitespace-nowrap font-mono text-xs">
        <TableHead names={head.map(String)} />
        <tbody>
          {body.map((row, index) => (
            <TableRow key={index}>
              {row.map((cell, column) => (
                <TableCell key={head[column]} className="h-7 px-3">
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </tbody>
      </LongTable>
    </Scroll>
  );
  // biome-ignore-end lint/suspicious/noArrayIndexKey: the rows never reorder.
}

function Fold({
  title,
  open,
  children,
}: {
  title: ReactNode;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <Panel>
      <PanelFold open={open}>
        <PanelToggle>{title}</PanelToggle>
        <PanelBody className="px-4">{children}</PanelBody>
      </PanelFold>
    </Panel>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-2.5 border-line not-first:border-t not-first:pt-4">
      <h3 className="text-xl">{title}</h3>
      {children}
    </section>
  );
}

// what Phigros++ adds to the game, at an end of the segment it's in
const ADDED = "absolute inset-y-0 w-1 bg-[#ff4fa8]";

// the patcher's own words, not translated
function Found({ run: { file, log, report: r } }: { run: Run }) {
  const { number } = useFormat();
  const stubbed = r.hooks?.filter(({ stub }) => stub) ?? [];
  const named = r.hooks?.filter(({ named }) => named) ?? [];
  // what Phigros++ adds to a segment, at its start and its end
  const added: Record<string, [start?: string | false, end?: string | false]> = {
    __TEXT: [r.load !== undefined && `LC_LOAD_DYLIB at ${hex(r.load)}`],
    __PHIGROSPP: [r.stubs && `stubs from ${hex(r.stubs[0])}`],
    __DATA: [false, r.slots && `slots from ${hex(r.slots[0])}`],
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Part title="IPA">
        <Facts
          rows={[
            ["file", `${file.name}, ${number(file.size)} bytes`],
            ["phigros++", r.version && `${r.version}, signed by the release key`],
            ["game", r.game && `Phigros ${r.game}, with a library for ${r.games?.join(", ")}`],
            ["entries", r.entries && number(r.entries)],
            ["output", r.size && `Phigros++.ipa, ${number(r.size)} bytes`],
          ]}
        />
        {r.dropped && (
          <Fold title={`${r.dropped.length} entries left out`}>
            <ul className="wrap-anywhere font-mono text-xs">
              {r.dropped.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </Fold>
        )}
      </Part>
      {r.segments && (
        <Part title="UnityFramework">
          <Facts
            rows={[
              ["cryptid", `${r.cryptid} (${r.cryptid ? "encrypted" : "decrypted"})`],
              [
                "LC_LOAD_DYLIB",
                r.load !== undefined &&
                  `@executable_path/Frameworks/libphigrospp.dylib at ${hex(r.load)}`,
              ],
            ]}
          />
          {/* the segments by their size in memory */}
          <div className="slanted mx-1 flex gap-0.5 font-mono text-xs">
            {r.segments.map(({ name, vmaddr, vmsize }) => (
              <div
                key={name}
                className="relative min-w-0 overflow-hidden bg-white/12 px-2 py-1"
                style={{ flexGrow: vmsize }}
                title={[`${name} ${hex(vmaddr)} to ${hex(vmaddr + vmsize)}`, ...(added[name] ?? [])]
                  .filter(Boolean)
                  .join(", ")}
              >
                {added[name]?.[0] && <span className={`${ADDED} start-0`} />}
                <span className="upright inline-block">{name}</span>
                {added[name]?.[1] && <span className={`${ADDED} end-0`} />}
              </div>
            ))}
          </div>
          <Table
            name="segments"
            rows={[
              [
                "segment",
                "vmaddr",
                "vmsize",
                "fileoff",
                "filesize",
                "sections",
                "chained pointers",
              ],
              ...r.segments.map((segment) => [
                segment.name,
                hex(segment.vmaddr),
                hex(segment.vmsize),
                hex(segment.fileoff),
                hex(segment.filesize),
                segment.sections.length,
                segment.format ? `format ${segment.format}, ${segment.pages} pages` : "none",
              ]),
            ]}
          />
          <Fold
            title={`${r.segments.reduce((sum, { sections }) => sum + sections.length, 0)} sections`}
          >
            <Table
              name="sections"
              rows={[
                ["section", "segment", "addr", "size", "offset"],
                ...r.segments.flatMap((segment) =>
                  segment.sections.map(({ name, addr, size, offset }) => [
                    name,
                    segment.name,
                    hex(addr),
                    hex(size),
                    hex(offset),
                  ]),
                ),
              ]}
            />
          </Fold>
        </Part>
      )}
      {r.modules && (
        <Part title="il2cpp">
          <Facts
            rows={[
              [
                "global-metadata.dat",
                `version ${r.metadata}, ${number(r.types ?? 0)} types in ${r.modules.length} images`,
              ],
              ["Il2CppCodeRegistration", hex(r.codeRegistration ?? 0)],
              ["Il2CppMetadataRegistration", hex(r.metadataRegistration ?? 0)],
              ["methods", r.methods && `${number(r.methods)} with code`],
            ]}
          />
          <Table
            name="Il2CppCodeGenModule"
            rows={[
              ["Il2CppCodeGenModule", "at", "methods"],
              ...r.modules.map(({ name, at, methods }) => [name, hex(at), number(methods)]),
            ]}
          />
        </Part>
      )}
      {r.hooks && r.stubs && r.slots && (
        <Part title="Hooks">
          <Facts
            rows={[
              ["without JIT", `${stubbed.length} methods`],
              [
                "with JIT only",
                r.hooks.length > stubbed.length &&
                  `${r.hooks.length - stubbed.length}, whose first instruction can't move`,
              ],
              ["used today", `${named.length}, listed below, the others are for updates and mods`],
              ["stubs", `${hex(r.stubs[0])} to ${hex(r.stubs[1])}`],
              ["slots", `${hex(r.slots[0])} to ${hex(r.slots[1])}`],
            ]}
          />
          <Table
            name="hooks"
            rows={[
              ["at", "stub", "slot", "method"],
              ...named.map(({ name, at, stub, slot }) => [
                hex(at),
                stub ? hex(stub) : "JIT only",
                stub ? hex(slot) : "",
                name,
              ]),
            ]}
          />
        </Part>
      )}
      <Part title="Log">
        <ol className="grid gap-1 wrap-anywhere font-mono text-xs">
          {log.map(({ at, line }, i) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: a line only ever comes after the others.
              key={i}
              className="grid grid-cols-[4rem_4rem_minmax(0,1fr)] gap-x-4 @max-xl:grid-cols-[4rem_minmax(0,1fr)]"
            >
              <time className="text-end text-dim @max-xl:text-start">
                {(at / 1000).toFixed(3)} s
              </time>
              <time className="text-end text-dim @max-xl:text-start">
                +{Math.round(at - (log[i - 1]?.at ?? 0))} ms
              </time>
              <span className="@max-xl:col-span-full @max-xl:mb-1.5">{line}</span>
            </li>
          ))}
        </ol>
      </Part>
    </div>
  );
}

// the library is used only once the release key signature is checked, the IPA never leaves the device. Beta patches
// with the highest version among the newest releases, as the game's Updates channel
export function Patcher({ beta: asked }: { beta: boolean }) {
  const p = useT().pppPage;
  const { number } = useFormat();
  const [beta, setBeta] = useState(asked);
  const [pack, setPack] = useState<Pack | Error>();
  const [run, setRun] = useState<Run>();
  const ready = pack && !(pack instanceof Error);
  // the kit tells of the files it takes then of those it doesn't, before the page renders again
  const running = useRef(false);
  const busy = run && !run.url && !run.error;

  useEffect(() => {
    let current = true;
    setPack(undefined);
    void (async () => {
      const response = await fetch(beta ? "/ios/beta/phigrospp.ios" : "/ios/phigrospp.ios");
      if (!response.ok) throw new Error(`phigros.tools answered ${response.status}`);
      const data = await opened(new Uint8Array(await response.arrayBuffer()));
      const { version, games, discord } = (await import("../ipa")).unpack(data);
      if (!discord) return { data, version, games };
      const sdk = await fetch(`/ios/discord/${discord}.dylib`);
      if (!sdk.ok) throw new Error(`phigros.tools answered ${sdk.status}`);
      return { data, version, games, sdk: new Uint8Array(await sdk.arrayBuffer()) };
    })()
      .catch((error: Error) => error)
      .then((found) => current && setPack(found));
    return () => {
      current = false;
    };
  }, [beta]);

  // free the patched IPA when another one is patched or the page is left
  const url = run?.url;
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  async function start(file: File) {
    if (!ready || running.current) return;
    running.current = true;
    const began = performance.now();
    const merge = (next: Partial<Run>) => setRun((run) => run && { ...run, ...next });
    setRun({ file, report: {}, log: [] });
    const tell: Tell = (line, facts) => {
      const at = performance.now() - began;
      setRun(
        (run) =>
          run && {
            ...run,
            report: { ...run.report, ...facts },
            log: [...run.log, { at, line }],
          },
      );
      // let the page paint the log before the next step blocks it
      return new Promise((resolve) => setTimeout(resolve));
    };
    try {
      const { patch } = await import("../ipa");
      const parts = await patch(file, pack.data, icon, tell, pack.sdk);
      merge({ url: URL.createObjectURL(new Blob(parts, { type: "application/octet-stream" })) });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      await tell(reason);
      merge({ error: reason });
    } finally {
      running.current = false;
    }
  }

  const { report, log } = run ?? { report: {} as Partial<Report>, log: [] };
  const failure =
    pack instanceof Error
      ? p.patchNoPack
      : run?.error &&
        (report.cryptid
          ? p.patchEncrypted
          : report.game && !report.games?.includes(report.game)
            ? p.patchUnsupported(report.game, report.games?.join(", ") ?? "")
            : p.patchFailed);
  return (
    <div className="@container grid grid-cols-[minmax(0,1fr)] gap-4 bg-black/35 p-4">
      <FileUpload
        className="mx-4 px-8"
        accept=".ipa"
        disabled={!ready || !!busy}
        onFiles={([file]) => void start(file!)}
        // some browsers save an IPA as a zip: patching tells what's wrong with any other file
        onReject={([rejected]) => rejected!.why === "type" && void start(rejected!.file)}
      >
        <Upload />
        {p.patchDrop}
      </FileUpload>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-[1_1_18rem]">
          <div className="flex items-center gap-3">
            {busy && <Spinner aria-hidden="true" className="size-5 shrink-0" />}
            <p role="status" className={failure ? "text-perfect" : undefined}>
              {failure ||
                (run?.url
                  ? p.patchReady(
                      number(log[log.length - 1]!.at / 1000, { maximumFractionDigits: 1 }),
                    )
                  : run && p.patchWorking)}
            </p>
          </div>
          <Note>
            {pack instanceof Error
              ? pack.message
              : pack && p.patchPack(pack.version, pack.games.join(", "))}
          </Note>
        </div>
        <Segments aria-label={p.patchChannel} disabled={!!busy}>
          {["Stable", "Beta"].map((name) => (
            <Segment
              key={name}
              checked={beta === (name === "Beta")}
              onChange={() => setBeta(name === "Beta")}
            >
              {name}
            </Segment>
          ))}
        </Segments>
        {run?.url && (
          <ButtonLink className="mx-1" href={run.url} download="Phigros++.ipa">
            {p.patchDownload} <ArrowDown className="size-5" />
          </ButtonLink>
        )}
      </div>
      {run && (
        // opened on failure so the log says why
        <Fold title={p.patchDetails} open={!!failure || undefined}>
          <Found run={run} />
        </Fold>
      )}
    </div>
  );
}

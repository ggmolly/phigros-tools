import {
  ArrowRight,
  Button,
  ButtonLink,
  Dialog,
  DialogClose,
  DialogHead,
  DialogText,
  DialogTitle,
  FileUploadButton,
} from "judgeline";
import { type ReactNode, useRef, useState } from "react";
import type { SaveDocumentV1 } from "../document";
import { Rich, useFormat, useT } from "../i18n";
import { errorText } from "../i18n/errors";
import type { SongRecord } from "../modules";
import { parseScores } from "../scores-file";
import type { LoginCode, LoginStatus } from "../taptap";
import { Note, Section } from "./primitives";
import { QrCode } from "./qr";

// the ways to fill the page without typing: the save TapTap keeps, or the scores another bot exported
export function Bring({
  onSave,
  onScores,
}: {
  onSave: (save: SaveDocumentV1) => void;
  onScores: (songs: SongRecord[]) => void;
}) {
  const b = useT().bring;
  const { number } = useFormat();
  const [result, setResult] = useState<{ songs: SongRecord[]; skipped: number }>();
  const [error, setError] = useState("");
  const count = result?.songs.flatMap((song) => song.levels).filter(Boolean).length;

  async function openFile(file?: File) {
    if (!file) return;
    setError("");
    setResult(undefined);
    try {
      const found = parseScores(await file.text());
      onScores(found.songs);
      setResult(found);
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <Section title={b.title}>
      <p className="max-w-184 text-dim">{b.text}</p>
      <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(20rem,100%),1fr))] gap-4.5">
        <Way title={b.taptap} text={b.taptapText}>
          <TapTapLogin
            onSave={(save) => {
              setError("");
              onSave(save);
              setResult({ songs: save.songs, skipped: 0 });
            }}
          />
        </Way>
        <Way title={b.file} text={<Rich text={b.fileText} />}>
          <FileUploadButton
            accept=".csv,.json"
            onFiles={([file]) => void openFile(file)}
            // reading it says what's wrong with it
            onReject={([rejected]) => void openFile(rejected?.file)}
          >
            {b.choose}
          </FileUploadButton>
        </Way>
      </div>
      <p role="status" className={`not-empty:mt-4 ${error ? "text-red" : ""}`}>
        {error || (count && b.brought(number(count)))}
        {!!result?.skipped && ` ${b.skipped(number(result.skipped))}`}
      </p>
    </Section>
  );
}

function Way({ title, text, children }: { title: string; text: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-rows-[auto_1fr_auto] justify-items-start gap-2 bg-black/35 px-5 pt-4 pb-5">
      <h3 className="text-lg">{title}</h3>
      <p className="text-dim">{text}</p>
      <div className="mt-2 px-1.5">{children}</div>
    </div>
  );
}

function TapTapLogin({ onSave }: { onSave: (save: SaveDocumentV1) => void }) {
  const t = useT();
  const b = t.bring;
  const [open, setOpen] = useState(false);
  const login = useRef<AbortController>(undefined);
  const [code, setCode] = useState<LoginCode>();
  const [status, setStatus] = useState<LoginStatus | "loading">("loading");
  const [error, setError] = useState("");

  async function start() {
    login.current?.abort();
    login.current = new AbortController();
    const { signal } = login.current;
    setCode(undefined);
    setStatus("loading");
    setError("");
    try {
      const taptap = await import("../taptap");
      const next = await taptap.loginCode(signal);
      setCode(next);
      setStatus("waiting");
      onSave(await taptap.taptapSave(next, setStatus, signal));
      setOpen(false);
    } catch (e) {
      if (!signal.aborted) setError(errorText(e));
    }
  }
  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
          void start();
        }}
      >
        {b.logIn}
      </Button>
      <Dialog
        modal={open}
        closedby="any"
        onClose={() => {
          setOpen(false);
          login.current?.abort();
        }}
      >
        <DialogHead>
          <DialogTitle>{b.logIn}</DialogTitle>
          <DialogClose aria-label={t.ppp.close} />
        </DialogHead>
        <DialogText>
          <Rich text={b.scan} />
        </DialogText>
        <div className="flex flex-wrap items-center gap-6.5">
          {/* only a screen with a mouse isn't the phone that scans */}
          <div className="hidden size-44 shrink-0 bg-white/6 pointer-fine:block">
            {code && !error && <QrCode text={code.url} />}
          </div>
          <div className="grid flex-[1_1_12rem] justify-items-start gap-3">
            {code && !error && (
              <p className="text-dim">
                {b.code}{" "}
                <strong className="ms-1.5 font-medium text-2xl text-white tracking-[0.12em]">
                  {code.shown}
                </strong>
              </p>
            )}
            <p role="status" className={error ? "text-red" : "text-dim"}>
              {error || b[status]}
            </p>
            {error ? (
              <Button onClick={() => void start()}>
                {b.again}
                <ArrowRight className="size-5" />
              </Button>
            ) : (
              code && (
                <ButtonLink href={code.url} target="_blank" rel="noopener noreferrer">
                  {b.open}
                  <ArrowRight className="size-5" />
                </ButtonLink>
              )
            )}
          </div>
        </div>
        <Note>{b.privacy}</Note>
      </Dialog>
    </>
  );
}

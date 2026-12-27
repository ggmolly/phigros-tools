import { useRef, useState } from "react";
import type { SaveDocumentV1 } from "../document";
import { Rich, useFormat, useT } from "../i18n";
import { errorText } from "../i18n/errors";
import type { SongRecord } from "../modules";
import { parseScores } from "../scores-file";
import type { LoginCode, LoginStatus } from "../taptap";
import { Arrow } from "./arrow";
import { DialogHead } from "./primitives";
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
    <section className="panel">
      <h2 className="panel-title">{b.title}</h2>
      <p className="meta rebuild-lead">{b.text}</p>
      <div className="bring-ways">
        <div>
          <h3>{b.taptap}</h3>
          <p className="meta">{b.taptapText}</p>
          <TapTapLogin
            onSave={(save) => {
              setError("");
              onSave(save);
              setResult({ songs: save.songs, skipped: 0 });
            }}
          />
        </div>
        <div>
          <h3>{b.file}</h3>
          <p className="meta">
            <Rich text={b.fileText} />
          </p>
          <label className="btn">
            {b.choose}
            <input
              className="file-input"
              type="file"
              accept=".csv,.json"
              onChange={(e) => {
                void openFile(e.currentTarget.files?.[0]);
                e.currentTarget.value = "";
              }}
            />
          </label>
        </div>
      </div>
      <p role="status" className={error ? "negative" : "bring-result"}>
        {error || (count && b.brought(number(count)))}
        {!!result?.skipped && ` ${b.skipped(number(result.skipped))}`}
      </p>
    </section>
  );
}

function TapTapLogin({ onSave }: { onSave: (save: SaveDocumentV1) => void }) {
  const t = useT();
  const b = t.bring;
  const dialog = useRef<HTMLDialogElement>(null);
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
      dialog.current?.close();
    } catch (e) {
      if (!signal.aborted) setError(errorText(e));
    }
  }
  return (
    <>
      <button
        type="button"
        className="btn"
        onClick={() => {
          dialog.current?.showModal();
          void start();
        }}
      >
        {b.logIn}
      </button>
      <dialog
        ref={dialog}
        closedby="any"
        aria-labelledby="taptap-heading"
        onClose={() => login.current?.abort()}
      >
        <DialogHead id="taptap-heading" title={b.logIn} close={t.ppp.close} />
        <p className="meta">
          <Rich text={b.scan} />
        </p>
        <div className="taptap-login">
          <div className="taptap-qr">{code && !error && <QrCode text={code.url} />}</div>
          <div className="taptap-side">
            {code && !error && (
              <p className="meta">
                {b.code} <strong>{code.shown}</strong>
              </p>
            )}
            <p role="status" className={error ? "negative" : "meta"}>
              {error || b[status]}
            </p>
            {error ? (
              <button type="button" className="btn" onClick={() => void start()}>
                {b.again} <Arrow />
              </button>
            ) : (
              code && (
                <a className="btn" href={code.url} target="_blank" rel="noopener noreferrer">
                  {b.open} <Arrow />
                </a>
              )
            )}
          </div>
        </div>
        <p className="meta small">{b.privacy}</p>
      </dialog>
    </>
  );
}

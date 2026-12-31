import { useRef, useState } from "react";
import { exportPhc, verify } from "../../coo";
import { covers, download, exportPezZip, exportZip } from "../../editor/export";
import type { EditorMessages } from "../../editor/messages/en";
import { FILE, loadFile } from "../../editor/projects";
import { useEditor, useEditorT } from "./context";

type Credit = keyof EditorMessages["export"]["missing"];

export function Export() {
  const t = useEditorT();
  const { state, song, cover } = useEditor();
  const { doc } = state;
  const dialog = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [missing, setMissing] = useState<Credit[]>([]);
  const name = `${doc.meta.title || t.list.untitled} ${doc.meta.level}`;
  // browsers without popovers (Chrome before 114, Safari before 17) show the menu in place
  const close = () => menu.current?.hidePopover?.();

  // the project's own files, by their names
  const owned = async () => {
    const own = new Map<string, Uint8Array>();
    for (const f of doc.files) {
      const file = await loadFile(doc.id, FILE(f.id));
      if (file) own.set(f.id, file.bytes);
    }
    return own;
  };
  const zip = async () => {
    const image = await loadFile(doc.id, "cover");
    const files = image && (await covers(image));
    const zipped = exportZip(doc, { audio: song, ...files, own: await owned() });
    download(zipped, `${name}.zip`, "application/zip");
  };
  const pez = async () => {
    close();
    const zipped = exportPezZip(doc, { audio: song, cover, own: await owned() });
    download(zipped, `${name}.pez`, "application/zip");
  };
  const ask = () => {
    close();
    const lacking = verify(doc, song?.duration)
      .map((issue) => issue.kind)
      .filter((kind): kind is Credit => kind in t.export.missing);
    setMissing(lacking);
    if (lacking.length) dialog.current?.showModal();
    else void zip();
  };

  return (
    <>
      <button type="button" className="btn btn-ghost" popoverTarget="editor-export">
        {t.export.label}
      </button>
      <div ref={menu} id="editor-export" popover="auto" className="editor-menu">
        <button
          type="button"
          className="editor-pick"
          onClick={() => {
            close();
            download(exportPhc(doc), `${name}.phc`, "application/octet-stream");
          }}
        >
          {t.export.phc}
        </button>
        <button type="button" className="editor-pick" onClick={ask}>
          {t.export.zip}
        </button>
        <button type="button" className="editor-pick" onClick={() => void pez()}>
          {t.export.pez}
        </button>
      </div>
      <dialog ref={dialog} closedby="any" aria-labelledby="export-heading">
        <h2 id="export-heading">{t.export.title}</h2>
        <p className="meta">{t.export.body}</p>
        <ul className="editor-missing-list">
          {missing.map((kind) => (
            <li key={kind}>{t.export.missing[kind]}</li>
          ))}
        </ul>
        <form method="dialog" className="dialog-actions editor-dialog-actions">
          <button type="submit" className="btn btn-ghost">
            {t.export.cancel}
          </button>
          <button type="submit" className="btn" onClick={() => void zip()}>
            {t.export.anyway}
          </button>
        </form>
      </dialog>
    </>
  );
}

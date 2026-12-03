import { useRef, useState } from "react";
import { covers, download, exportPhc, exportZip } from "../../editor/export";
import type { EditorMessages } from "../../editor/messages/en";
import { loadFile } from "../../editor/projects";
import { verify } from "../../editor/verify";
import { useEditor, useEditorT } from "./context";

type Credit = keyof EditorMessages["export"]["missing"];

/** The transport's Export menu: the chart alone, or the song folder, asking first when it lacks what the game wants. */
export function Export() {
  const t = useEditorT();
  const { state, song } = useEditor();
  const { doc } = state;
  const dialog = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [missing, setMissing] = useState<Credit[]>([]);
  const name = `${doc.meta.title || t.list.untitled} ${doc.meta.level}`;

  const zip = async () => {
    const image = await loadFile(doc.id, "cover");
    const files = image && (await covers(image));
    download(exportZip(doc, { audio: song, ...files }), `${name}.zip`, "application/zip");
  };
  const ask = () => {
    menu.current?.hidePopover();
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
            menu.current?.hidePopover();
            download(exportPhc(doc), `${name}.phc`, "application/octet-stream");
          }}
        >
          {t.export.phc}
        </button>
        <button type="button" className="editor-pick" onClick={ask}>
          {t.export.zip}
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

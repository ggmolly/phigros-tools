import {
  Button,
  Dialog,
  DialogActions,
  DialogText,
  DialogTitle,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
} from "judgeline";
import { useState } from "react";
import { exportPhc, verify } from "../../coo";
import { covers, download, exportPezZip, exportZip } from "../../editor/export";
import type { EditorMessages } from "../../editor/messages/en";
import { FILE, loadFile } from "../../editor/projects";
import { useEditor, useEditorT } from "./context";
import { SMALL } from "./controls";

type Credit = keyof EditorMessages["export"]["missing"];

export function Export() {
  const t = useEditorT();
  const { state, song, cover } = useEditor();
  const { doc } = state;
  const [asking, setAsking] = useState(false);
  const [missing, setMissing] = useState<Credit[]>([]);
  const name = `${doc.meta.title || t.list.untitled} ${doc.meta.level}`;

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
    const zipped = exportPezZip(doc, { audio: song, cover, own: await owned() });
    download(zipped, `${name}.pez`, "application/zip");
  };
  const ask = () => {
    const lacking = verify(doc, song?.duration)
      .map((issue) => issue.kind)
      .filter((kind): kind is Credit => kind in t.export.missing);
    setMissing(lacking);
    if (lacking.length) setAsking(true);
    else void zip();
  };

  return (
    <>
      <Menu>
        <MenuButton look="glass" className={SMALL}>
          {t.export.label}
        </MenuButton>
        <MenuList className="w-max">
          <MenuItem
            onClick={() => download(exportPhc(doc), `${name}.phc`, "application/octet-stream")}
          >
            {t.export.phc}
          </MenuItem>
          <MenuItem onClick={ask}>{t.export.zip}</MenuItem>
          <MenuItem onClick={() => void pez()}>{t.export.pez}</MenuItem>
        </MenuList>
      </Menu>
      <Dialog modal={asking} closedby="any" onClose={() => setAsking(false)}>
        <DialogTitle>{t.export.title}</DialogTitle>
        <DialogText>{t.export.body}</DialogText>
        <ul className="list-disc ps-6">
          {missing.map((kind) => (
            <li key={kind}>{t.export.missing[kind]}</li>
          ))}
        </ul>
        <DialogActions>
          <Button look="glass" onClick={() => setAsking(false)}>
            {t.export.cancel}
          </Button>
          <Button
            onClick={() => {
              setAsking(false);
              void zip();
            }}
          >
            {t.export.anyway}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

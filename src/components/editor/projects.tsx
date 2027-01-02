import { useNavigate } from "@tanstack/react-router";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogText,
  DialogTitle,
  FileUpload,
  FileUploadButton,
  Panel,
  PanelBody,
  PanelHead,
  Upload,
} from "judgeline";
import { useEffect, useState } from "react";
import type { Project } from "../../coo";
import {
  deleteProject,
  isHeld,
  listProjects,
  loadProject,
  type ProjectRow,
  saveProject,
} from "../../editor/projects";
import { useFormat } from "../../i18n";
import { PageHead } from "../chrome";
import { useDrop } from "../drop";
import { ToCard } from "../links";
import { Difficulty, Note } from "../primitives";
import { EditorText, useEditorT } from "./context";
import { ROW, SMALL, UPLOAD } from "./controls";
import { AUDIO, blank, duplicate, saveOpened } from "./files";

export function Projects() {
  return (
    <EditorText>
      <List />
    </EditorText>
  );
}

function List() {
  const t = useEditorT();
  const format = useFormat();
  const navigate = useNavigate();
  const [rows, setRows] = useState<ProjectRow[]>();
  const [error, setError] = useState<string>();
  // kept once the dialog closes, which still shows its name on its way out
  const [doomed, setDoomed] = useState<ProjectRow>();
  const [asking, setAsking] = useState(false);
  const refresh = () => listProjects().then(setRows);

  // biome-ignore lint/correctness/useExhaustiveDependencies: listed once, then after each change.
  useEffect(() => {
    void refresh();
  }, []);

  const open = (doc: Project) => {
    // the browser may clear an origin's storage under pressure unless it is asked not to
    if (!rows?.length) void navigator.storage?.persist();
    return navigate({ to: "/editor/$id", params: { id: doc.id } });
  };

  const make = async () => {
    const doc = blank();
    await saveProject(doc);
    await open(doc);
  };

  const pick = async (file?: File) => {
    if (!file) return;
    setError(undefined);
    const doc = await saveOpened(file);
    if (doc === "unknown") setError(t.list.unknown);
    else if (doc === "size") setError(t.song.tooBig);
    else if (doc === "decode") setError(t.song.undecodable);
    else await open(doc);
  };
  const drop = useDrop((file) => void pick(file));
  const picker = {
    accept: `.phc,.json,.zip,.pez,${AUDIO}`,
    onFiles: ([file]: File[]) => void pick(file),
    onReject: () => setError(t.list.unknown),
  };

  const copy = async (row: ProjectRow) => {
    const doc = (await loadProject(row.id))!;
    await duplicate(doc, t.list.copyOf(doc.meta.title || t.list.untitled));
    await refresh();
  };

  const remove = async () => {
    if (!doomed) return;
    setAsking(false);
    setError(undefined);
    // the tab that has it open would save it again, without its files
    if (await isHeld(doomed.id)) return setError(t.taken.title);
    await deleteProject(doomed.id);
    await refresh();
  };

  return (
    // the whole list takes a dropped song or chart
    <div
      className="min-h-[60svh] outline-glow -outline-offset-2 data-over:bg-glow/15 data-over:outline-2"
      {...drop}
    >
      <PageHead title={t.list.title} intro={t.list.intro}>
        <Button onClick={() => void make()}>{t.list.new}</Button>
        <FileUploadButton {...picker} className={UPLOAD}>
          {t.list.open}
        </FileUploadButton>
      </PageHead>
      {error && <Alert className="mb-4 text-base">{error}</Alert>}
      {rows?.length === 0 && (
        <FileUpload {...picker} className="mx-6 min-h-52">
          <Upload />
          {t.list.empty}
        </FileUpload>
      )}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-4">
        {rows?.map((row) => (
          <li key={row.id} className="min-w-0 animate-rise stagger">
            <Panel>
              <PanelHead className="col-span-full hover:text-glow">
                <Difficulty level={row.level} />
                <ToCard to="/editor/$id" params={{ id: row.id }} className="truncate text-xl">
                  {row.title || t.list.untitled}
                </ToCard>
              </PanelHead>
              <PanelBody className="grid gap-3">
                <Note>
                  {row.difficulty > 0 && `${row.difficulty} · `}
                  {t.list.notes(row.notes)} ·{" "}
                  {t.list.edited(format.date(row.edited, { dateStyle: "medium" }))}
                </Note>
                <div className={ROW}>
                  <Button look="glass" className={SMALL} onClick={() => void copy(row)}>
                    {t.list.duplicate}
                  </Button>
                  <Button
                    look="glass"
                    className={SMALL}
                    onClick={() => {
                      setDoomed(row);
                      setAsking(true);
                    }}
                  >
                    {t.list.delete}
                  </Button>
                </div>
              </PanelBody>
            </Panel>
          </li>
        ))}
      </ul>
      <Dialog modal={asking} closedby="any" onClose={() => setAsking(false)}>
        <DialogTitle>{t.list.deleteTitle}</DialogTitle>
        <DialogText>{t.list.deleteBody(doomed?.title || t.list.untitled)}</DialogText>
        <DialogActions>
          <Button look="glass" onClick={() => setAsking(false)}>
            {t.list.cancel}
          </Button>
          <Button look="danger" onClick={() => void remove()}>
            {t.list.delete}
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}

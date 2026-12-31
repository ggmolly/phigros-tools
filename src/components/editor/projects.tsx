import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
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
import { useDrop } from "../drop";
import { Difficulty } from "../primitives";
import { EditorText, useEditorT } from "./context";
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
  const [doomed, setDoomed] = useState<ProjectRow>();
  const dialog = useRef<HTMLDialogElement>(null);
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

  const copy = async (row: ProjectRow) => {
    const doc = (await loadProject(row.id))!;
    await duplicate(doc, t.list.copyOf(doc.meta.title || t.list.untitled));
    await refresh();
  };

  const remove = async () => {
    if (!doomed) return;
    setError(undefined);
    // the tab that has it open would save it again, without its files
    if (await isHeld(doomed.id)) return setError(t.taken.title);
    await deleteProject(doomed.id);
    await refresh();
  };

  return (
    <div className="editor-drop" {...drop}>
      <div className="leaderboard-head">
        <div>
          <h1>{t.list.title}</h1>
          <p className="meta">{t.list.intro}</p>
        </div>
        <div className="editor-list-actions">
          <button type="button" className="btn" onClick={() => void make()}>
            {t.list.new}
          </button>
          <label className="btn btn-ghost">
            {t.list.open}
            <input
              className="file-input"
              type="file"
              accept={`.phc,.json,.zip,.pez,${AUDIO}`}
              onChange={(event) => {
                void pick(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        </div>
      </div>
      {error && <p className="warning">{error}</p>}
      {rows?.length === 0 && (
        <section className="panel">
          <p className="meta">{t.list.empty}</p>
        </section>
      )}
      <ul className="editor-projects">
        {rows?.map((row) => (
          <li key={row.id} className="panel editor-project">
            <Link to="/editor/$id" params={{ id: row.id }} className="editor-project-link">
              <Difficulty level={row.level} />
              <span className="editor-project-title">{row.title || t.list.untitled}</span>
            </Link>
            <p className="meta">
              {row.difficulty > 0 && `${row.difficulty} · `}
              {t.list.notes(row.notes)} ·{" "}
              {t.list.edited(format.date(row.edited, { dateStyle: "medium" }))}
            </p>
            <div className="editor-project-actions">
              <button type="button" className="btn btn-ghost" onClick={() => void copy(row)}>
                {t.list.duplicate}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-danger"
                onClick={() => {
                  setDoomed(row);
                  dialog.current?.showModal();
                }}
              >
                {t.list.delete}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <dialog ref={dialog} closedby="any" aria-labelledby="delete-heading">
        <h2 id="delete-heading">{t.list.deleteTitle}</h2>
        <p className="meta">{t.list.deleteBody(doomed?.title || t.list.untitled)}</p>
        <form method="dialog" className="dialog-actions editor-dialog-actions">
          <button type="submit" className="btn btn-ghost">
            {t.list.cancel}
          </button>
          <button type="submit" className="btn btn-danger" onClick={() => void remove()}>
            {t.list.delete}
          </button>
        </form>
      </dialog>
    </div>
  );
}

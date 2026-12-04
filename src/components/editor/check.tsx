import { groupBy } from "../../editor/edit";
import { secOf } from "../../editor/time";
import type { Issue } from "../../editor/verify";
import { useEditor, useEditorT } from "./context";

/** What the checks found, a group per kind with where each is: a click goes to it. */
export function Check() {
  const t = useEditorT();
  const { issues, session, state, marks, seek } = useEditor();
  if (!issues.length) return <p className="meta">{t.check.clean}</p>;

  const go = ({ ids, line, tick }: Issue) => {
    session.select(ids, line);
    if (tick !== undefined) seek(secOf(marks, tick), true);
  };
  const groups = groupBy(issues, (issue) => issue.kind);
  return (
    <div className="editor-checks">
      {[...groups].map(([kind, found]) => {
        const listed = found.filter((issue) => issue.ids.length);
        return (
          <section key={kind} className="editor-check">
            <h3>
              {t.check.kinds[kind]}
              {listed.length > 0 && (
                <span className="num">{listed.reduce((n, { ids }) => n + ids.length, 0)}</span>
              )}
            </h3>
            <ul>
              {listed.map((issue) => (
                <li key={`${issue.line}${issue.ids[0]}`}>
                  <button type="button" className="editor-pick" onClick={() => go(issue)}>
                    {issue.line && (
                      <span className="num">
                        {t.lines.line(state.doc.lines.findIndex((l) => l.id === issue.line))}
                      </span>
                    )}
                    <span className="meta">{t.check.items(issue.ids.length)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

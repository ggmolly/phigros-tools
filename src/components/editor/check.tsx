import { type Issue, secOf } from "../../coo";
import { Note } from "../primitives";
import { useEditor, useEditorT } from "./context";
import { Pick } from "./controls";

export function Check() {
  const t = useEditorT();
  const { issues, session, state, marks, seek } = useEditor();
  if (!issues.length) return <Note>{t.check.clean}</Note>;

  const go = ({ ids, line, tick }: Issue) => {
    session.select(ids, line);
    if (tick !== undefined) seek(secOf(marks, tick), true);
  };
  const groups = Map.groupBy(issues, (issue) => issue.kind);
  return (
    <div className="grid gap-4">
      {[...groups].map(([kind, found]) => {
        const listed = found.filter((issue) => issue.ids.length);
        return (
          <section key={kind}>
            <h3 className="flex items-baseline justify-between gap-4">
              {t.check.kinds[kind]}
              {listed.length > 0 && <span>{listed.reduce((n, { ids }) => n + ids.length, 0)}</span>}
            </h3>
            {listed.length > 0 && (
              <ul className="mt-1.5 grid gap-1 px-1">
                {listed.map((issue) => (
                  <li key={`${issue.line}${issue.ids[0]}`}>
                    <Pick aside={t.check.items(issue.ids.length)} onClick={() => go(issue)}>
                      {issue.line && (
                        <span>
                          {t.lines.line(state.doc.lines.findIndex((l) => l.id === issue.line))}
                        </span>
                      )}
                    </Pick>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

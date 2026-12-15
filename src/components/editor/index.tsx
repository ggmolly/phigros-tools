import { Link, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { apply, type Project, type Session, type Side, session } from "../../coo";
import {
  emptyProject,
  FILE,
  loadFile,
  loadProject,
  loadRow,
  type ProjectFile,
  saveFile,
  saveProject,
} from "../../editor/projects";
import { type Link as EditorLink, type Host, link } from "../../editor-link";
import { Clock } from "../../player/clock";
import { useSave } from "../../save-context";
import { Loading } from "../primitives";
import { EditorText, useEditorT } from "./context";
import { duplicate, storeAudio } from "./files";
import { Questions } from "./pair";
import { Workspace } from "./workspace";

const SAVE_DELAY = 1000;

export function Editor({ id }: { id: string }) {
  return (
    <EditorText>
      <Shell id={id} />
    </EditorText>
  );
}

// the last committed document and the link's marks, saved together
type Held = { s: Session; doc: Project; n: number; dirty: boolean; edited: number };
/** the song and the cover of the open project, as stored */
export type Media = { song?: ProjectFile; cover?: ProjectFile };
// `stamp` counts the project's files that arrived from the paired end, whose entries were there before them
export type Open = Media & { s: Session; id: string; ready: boolean; stamp: number };

/** saves the open project a second after the first change not saved, or right away on flush */
function saver(held: () => Held | undefined) {
  let timer = 0;
  const flush = () => {
    if (!timer) return;
    window.clearTimeout(timer);
    timer = 0;
    const h = held();
    if (h) void saveProject(h.doc, h);
  };
  return {
    later() {
      timer ||= window.setTimeout(flush, SAVE_DELAY);
    },
    flush,
  };
}

const read = (id: string) =>
  Promise.all([loadProject(id), loadRow(id), loadFile(id, "audio"), loadFile(id, "cover")]);

function Shell({ id }: { id: string }) {
  const t = useEditorT();
  const router = useRouter();
  const { credential: profile, storageReady } = useSave();
  // a window can play the game's end in development, to pair two windows
  const [as] = useState<Side>(() =>
    import.meta.env.DEV && new URLSearchParams(location.search).get("as") === "game"
      ? "game"
      : "window",
  );
  const [clock] = useState(() => new Clock());
  const [open, setOpen] = useState<Open | "missing">();
  const held = useRef<Held>(undefined);
  const linked = useRef<EditorLink>(undefined);
  const [current, setLink] = useState<EditorLink>();
  const [save] = useState(() => saver(() => held.current));

  // a session whose steps are saved and sent, no `files` keeps the open ones when the song is the same
  const start = (doc: Project, marks: Omit<Held, "s" | "doc">, files?: Media) => {
    save.flush();
    // a step of a project no longer open (a song decoding while another opened) is dropped
    const s = session(doc, (ops) => {
      if (held.current !== h) return;
      h.doc = s.state.doc;
      h.edited = Date.now();
      linked.current?.commit(ops);
      save.later();
    });
    s.select([], doc.lines[0]?.id);
    // the session's mirror: a project read from storage is unknown to coo, which loads it in `session`
    const h: Held = { ...marks, s, doc: s.state.doc };
    held.current = h;
    setOpen((was) => {
      const kept: Partial<Open> = typeof was === "object" && was.id === doc.id ? was : {};
      return {
        song: kept.song?.hash === doc.meta.audio?.hash ? kept.song : undefined,
        cover: kept.cover,
        ...files,
        s,
        id: doc.id,
        ready: doc.bpm.length > 0,
        stamp: kept.stamp ?? 0,
      };
    });
  };

  const [host] = useState<Host>(() => ({
    project: () => held.current,
    mark(n, dirty) {
      Object.assign(held.current!, { n, dirty });
      save.later();
    },
    remote(ops) {
      const h = held.current!;
      // no gesture under way: the committed document is the session's, else it is copied
      const idle = h.doc === h.s.state.doc;
      if (!idle) h.doc = apply(h.doc, ops).doc;
      h.s.remote(ops);
      if (idle) h.doc = h.s.state.doc;
      h.edited = Date.now();
      save.later();
    },
    load(doc) {
      start(doc, { ...held.current!, edited: Date.now() });
      save.later();
    },
    async open(id) {
      const [doc, row, song, cover] = await read(id);
      start(doc ?? emptyProject(id), doc ? marksOf(row) : { n: 0, dirty: false, edited: 0 }, {
        song,
        cover,
      });
      if (!doc) await saveProject(emptyProject(id), { n: 0, dirty: false });
      void router.navigate({ to: "/editor/$id", params: { id }, search: true });
    },
    async fork() {
      const { doc } = held.current!;
      await duplicate(doc, t.list.copyOf(doc.meta.title || t.list.untitled));
    },
    async readFile(hash) {
      const { doc } = held.current!;
      const entry = doc.files.find((f) => f.hash === hash);
      const name = doc.meta.audio?.hash === hash ? "audio" : entry && FILE(entry.id);
      const file = name && (await loadFile(doc.id, name));
      return file && file.hash === hash ? (file.bytes as Uint8Array<ArrayBuffer>) : undefined;
    },
    async saveFile(bytes, { name, hash, size, type }) {
      const { id } = held.current!.doc;
      const mine = (change: (was: Open) => Open) =>
        setOpen((was) => (typeof was === "object" && was.id === id ? change(was) : was));
      if (name) {
        await saveFile(id, FILE(name), { bytes, type, size, hash });
        return mine((was) => ({ ...was, stamp: was.stamp + 1 }));
      }
      const song = await storeAudio(id, new Blob([bytes], { type }));
      if (typeof song !== "string") mine((was) => ({ ...was, song }));
    },
    clock,
  }));

  // biome-ignore lint/correctness/useExhaustiveDependencies: a project opens when the address names another one.
  useEffect(() => {
    if (held.current?.doc.id === id) return;
    let shown = true;
    void read(id).then(([doc, row, song, cover]) => {
      if (!shown) return;
      if (!doc) {
        save.flush();
        held.current = undefined;
        return setOpen("missing");
      }
      start(doc, marksOf(row), { song, cover });
      linked.current?.opened();
    });
    return () => {
      shown = false;
    };
  }, [id]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: one link per profile, the host and the side never change.
  useEffect(() => {
    if (!storageReady) return;
    const l = link(profile?.signer, host, as);
    linked.current = l;
    setLink(l);
    return () => {
      l.close();
      linked.current = undefined;
    };
  }, [storageReady, profile?.playerId]);

  useEffect(() => {
    const hidden = () => document.visibilityState === "hidden" && save.flush();
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      save.flush();
      clock.load();
    };
  }, [save, clock]);

  if (open === "missing")
    return (
      <section className="panel editor-missing">
        <h1 className="panel-title">{t.missing.title}</h1>
        <p className="meta">{t.missing.body}</p>
        <Link to="/editor" className="btn">
          {t.missing.back}
        </Link>
      </section>
    );
  if (!open || !current) return <Loading className="panel editor-missing meta" />;
  return (
    <>
      {as === "window" && <Questions link={current} />}
      {open.ready ? (
        <Workspace
          key={open.id}
          {...open}
          setMedia={(media) =>
            setOpen((was) =>
              typeof was === "object" && was.id === open.id ? { ...was, ...media } : was,
            )
          }
          clock={clock}
          link={current}
          as={as}
          signedIn={!!profile}
        />
      ) : (
        <section className="panel editor-missing" role="status">
          <p className="meta">{t.pair.arriving}</p>
        </section>
      )}
    </>
  );
}

const marksOf = (row?: { n?: number; dirty?: boolean; edited?: number }) => ({
  n: row?.n ?? 0,
  dirty: row?.dirty ?? true,
  edited: row?.edited ?? 0,
});

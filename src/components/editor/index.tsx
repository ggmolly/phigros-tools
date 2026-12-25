import { Link, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { apply, type Project, type Session, type Side, session } from "../../coo";
import {
  emptyProject,
  FILE,
  holdProject,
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
/** a project held longer than this, in ms, is open in another tab, not just closing in the page left */
const TAKEN_AFTER = 300;

export function Editor({ id }: { id: string }) {
  return (
    <EditorText>
      <Shell id={id} />
    </EditorText>
  );
}

// the last committed document and the link's marks, saved together. `lock` keeps the project from other tabs
type Held = {
  s: Session;
  doc: Project;
  n: number;
  dirty: boolean;
  edited: number;
  lock: AbortController;
};
/** the song and the cover of the open project, as stored */
export type Media = { song?: ProjectFile; cover?: ProjectFile };
// `stamp` counts the project's files that arrived from the paired end, whose entries were there before them
export type Open = Media & { s: Session; id: string; ready: boolean; stamp: number };

/** saves the open project a second after the first change not saved, or right away on flush, which tells when it's done */
function saver(held: () => Held | undefined) {
  let timer = 0;
  let saved = Promise.resolve();
  const flush = () => {
    if (!timer) return saved;
    window.clearTimeout(timer);
    timer = 0;
    const h = held();
    if (h) saved = saveProject(h.doc, h);
    return saved;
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
  const [open, setOpen] = useState<Open | "missing" | "taken">();
  const held = useRef<Held>(undefined);
  // the lock of the project being opened, not yet `held`
  const taking = useRef<AbortController>(undefined);
  const linked = useRef<EditorLink>(undefined);
  const [current, setLink] = useState<EditorLink>();
  const [save] = useState(() => saver(() => held.current));

  // other tabs may open the project once its last changes are saved
  const close = () => {
    const lock = held.current?.lock;
    const saved = save.flush();
    held.current = undefined;
    void saved.finally(() => lock?.abort());
  };

  // reads a project once no other tab has it open, throws an AbortError when another is taken meanwhile
  const take = async (id: string) => {
    taking.current?.abort();
    const lock = new AbortController();
    taking.current = lock;
    const late = window.setTimeout(() => {
      close();
      setOpen("taken");
    }, TAKEN_AFTER);
    // the window playing the game's end opens the same projects as the one it pairs with
    await holdProject(as === "game" ? `game/${id}` : id, lock.signal).finally(() =>
      window.clearTimeout(late),
    );
    const found = await read(id);
    lock.signal.throwIfAborted();
    taking.current = undefined;
    return { lock, found };
  };

  // a session whose steps are saved and sent, no `files` keeps the open ones when the song is the same
  const start = (doc: Project, marks: Omit<Held, "s" | "doc">, files?: Media) => {
    if (held.current?.lock === marks.lock) void save.flush();
    else close();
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
    // a project closed while another tab has the next one syncs when it opens again
    remote(ops) {
      const h = held.current;
      if (!h) return;
      // no gesture under way: the committed document is the session's, else it is copied
      const idle = h.doc === h.s.state.doc;
      if (!idle) h.doc = apply(h.doc, ops).doc;
      h.s.remote(ops);
      if (idle) h.doc = h.s.state.doc;
      h.edited = Date.now();
      save.later();
    },
    load(doc) {
      if (!held.current) return;
      start(doc, { ...held.current, edited: Date.now() });
      save.later();
    },
    async open(id) {
      // what the game said while this waited for a lock is still heard once the page is left
      if (!linked.current) throw new Error("the editor is closed");
      const { lock, found } = await take(id);
      const [doc, row, song, cover] = found;
      const marks = doc ? marksOf(row) : { n: 0, dirty: false, edited: 0 };
      start(doc ?? emptyProject(id), { ...marks, lock }, { song, cover });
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
      if (!held.current) return;
      const { id } = held.current.doc;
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
    if (held.current?.doc.id !== id)
      take(id).then(
        ({ lock, found: [doc, row, song, cover] }) => {
          if (!doc) {
            close();
            lock.abort();
            return setOpen("missing");
          }
          start(doc, { ...marksOf(row), lock }, { song, cover });
          linked.current?.opened();
        },
        (cause: Error) => {
          if (cause.name !== "AbortError") throw cause;
        },
      );
    return () => taking.current?.abort();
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

  // biome-ignore lint/correctness/useExhaustiveDependencies: `close` only reads what never changes.
  useEffect(() => {
    const hidden = () => document.visibilityState === "hidden" && save.flush();
    // Safari drops the lock of a page it keeps for Back, which takes it again by loading anew
    const restored = (event: PageTransitionEvent) => event.persisted && location.reload();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pageshow", restored);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pageshow", restored);
      close();
      clock.load();
    };
  }, [save, clock]);

  if (open === "missing" || open === "taken")
    return (
      <section className="panel editor-missing">
        <h1 className="panel-title">{t[open].title}</h1>
        <p className="meta">{t[open].body}</p>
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

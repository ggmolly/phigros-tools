import { Link, useNavigate } from "@tanstack/react-router";
import { type RefObject, useEffect, useRef, useState } from "react";
import { useFormat, useT } from "../i18n";
import { errorText } from "../i18n/errors";
import { ideaPath, ideasPath, OPEN_IDEAS_PATH, type RoadmapSearch } from "../ideas";
import { useLiveData } from "../live";
import type { Signer } from "../phigrospp";
import { tagOf } from "../plays";
import {
  type Author,
  type Behind,
  BODY,
  type Idea,
  type IdeaRow,
  KINDS,
  type Kind,
  type Open,
  STAGES,
  type Stage,
  TITLE,
} from "../roadmap";
import { useSave } from "../save-context";
import { DISCORD_MARK } from "../site";
import { topics } from "../topics";
import { Arrow } from "./arrow";
import { Page } from "./chrome";
import { SignInDialog } from "./phigrospp";
import { DialogHead } from "./primitives";

const pathOf = (kind: Kind) => (kind === "bugs" ? "/roadmap/bugs" : "/roadmap");

// a Discord user wears Discord's mark, a profile of the site nothing
function By({ by }: { by: Author }) {
  return (
    <span className="road-by">
      {!by.player && (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={DISCORD_MARK} />
        </svg>
      )}
      <span>{by.name}</span>
    </span>
  );
}

function PostDialog({
  ref,
  kind: first,
  signer,
  tell,
}: {
  ref: RefObject<HTMLDialogElement | null>;
  kind: Kind;
  signer: Signer;
  tell: (text: string) => void;
}) {
  const t = useT();
  const r = t.roadmap;
  const { home } = useSave();
  const navigate = useNavigate();
  const [kind, setKind] = useState(first);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = home ? tagOf(home.profile.player) : "";
  async function submit(form: HTMLFormElement) {
    const typed = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const { postIdea } = await import("../ideas-signed");
      const { id } = await postIdea(signer, {
        kind,
        title: String(typed.get("title")),
        body: String(typed.get("body")),
      });
      ref.current?.close();
      form.reset();
      if (id) await navigate({ to: "/roadmap/$id", params: { id } });
      else tell(r.form.pending);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog ref={ref} className="road-post" closedby="any" aria-labelledby="road-post-heading">
      <DialogHead id="road-post-heading" title={r.post[kind]} close={t.ppp.close} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit(event.currentTarget);
        }}
      >
        <fieldset className="seg" aria-label={r.forum}>
          {KINDS.map((each) => (
            <button
              key={each}
              type="button"
              className="seg-option"
              aria-pressed={each === kind}
              onClick={() => setKind(each)}
            >
              {r.kind[each]}
            </button>
          ))}
        </fieldset>
        <label>
          <span className="field-label">{r.form.title}</span>
          <input className="field" name="title" required minLength={4} maxLength={TITLE} />
        </label>
        <label>
          <span className="field-label">{r.form.body[kind]}</span>
          <textarea
            className="field"
            name="body"
            rows={6}
            required
            minLength={10}
            maxLength={BODY}
          />
        </label>
        <p className="meta small">{r.form.note(name)}</p>
        <p className="warning" role="alert" hidden={!error}>
          {error}
        </p>
        <div className="dialog-actions">
          <span className="meta small">{r.form.as(name)}</span>
          <button type="submit" className="btn" disabled={busy}>
            {r.form.submit[kind]} <Arrow />
          </button>
        </div>
      </form>
    </dialog>
  );
}

// the stages gone through with their day, then the ones ahead
function Track({ idea }: { idea: Idea }) {
  const t = useT();
  const format = useFormat();
  const order: readonly Stage[] = STAGES[idea.kind];
  const ahead =
    idea.stage === "abandoned"
      ? []
      : order.slice(order.indexOf(idea.stage) + 1).filter((stage) => stage !== "abandoned");
  return (
    <ol className="road-track" aria-label={t.roadmap.stage}>
      {idea.path.map(([stage, at]) => (
        <li key={at} className={`stage-${stage}`}>
          {t.roadmap.stages[stage]}
          <time dateTime={new Date(at).toISOString()}>
            {format.date(at, { day: "numeric", month: "short" })}
          </time>
        </li>
      ))}
      {ahead.map((stage) => (
        <li key={stage} className="ahead">
          {t.roadmap.stages[stage]}
        </li>
      ))}
    </ol>
  );
}

function IdeaPanel({
  idea,
  voted,
  vote,
  tell,
}: {
  idea: Idea;
  voted: boolean;
  vote: () => void;
  tell: (text: string) => void;
}) {
  const t = useT();
  const r = t.roadmap;
  const format = useFormat();
  const { home } = useSave();
  const admin = home?.profile.roles.includes("admin");
  // who posted it and what was answered, asked again whenever the idea is told again
  const [behind, setBehind] = useState<Behind>();
  useEffect(() => {
    setBehind(undefined);
    if (!admin) return;
    let stale = false;
    void fetch(`/api/admin/idea?id=${idea.id}`)
      .then((response) => response.json())
      .then((got: Behind) => stale || setBehind(got));
    return () => {
      stale = true;
    };
  }, [admin, idea]);
  // the bot does it on Discord, which comes back as any change made there (server/roadmap.ts)
  const ask = (what: "stage" | "erase", asked: { stage?: Stage; message?: string }) =>
    void fetch(`/api/admin/${what}`, {
      method: "POST",
      body: JSON.stringify({ id: idea.id, ...asked }),
    }).then((response) => response.ok || tell(`✗ ${response.status}`));
  const day = (at: number) => format.date(at, { day: "numeric", month: "short", year: "numeric" });
  return (
    <article className="panel road-idea" data-nosnippet>
      <p className="road-facts">
        <span className={`status stage-${idea.stage}`}>{r.stages[idea.stage]}</span>
        <span>{r.kind[idea.kind]}</span>
        <span>{r.posted(day(idea.path[0]![1]))}</span>
      </p>
      <h2>{idea.title}</h2>
      {behind && (
        <p className="road-author">
          {behind.by.player ? (
            <Link to="/players/$id" params={{ id: behind.by.player }} className="road-by text-link">
              {behind.by.name}
            </Link>
          ) : (
            <By by={behind.by} />
          )}
          {behind.by.player && <span className="road-id">{r.fromSite}</span>}
        </p>
      )}
      <p className="road-message">{idea.body}</p>
      <Track idea={idea} />
      {admin && (
        <div className="road-admin">
          <span className="field-label">{r.setStage}</span>
          <div className="seg">
            {STAGES[idea.kind].map((stage) => (
              <button
                key={stage}
                type="button"
                className={`seg-option stage-${stage}`}
                aria-pressed={stage === idea.stage}
                onClick={() => ask("stage", { stage })}
              >
                {r.stages[stage]}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-danger"
            onClick={() => confirm(r.eraseThread) && ask("erase", {})}
          >
            {r.erase}
          </button>
        </div>
      )}
      <footer className="road-actions">
        {idea.kind === "suggestions" && (
          <button type="button" className="vote" aria-pressed={voted} onClick={vote}>
            <Up />
            {voted ? r.upvoted : r.upvote}
            <span>{idea.votes}</span>
          </button>
        )}
        {behind && (
          <>
            <a
              className="btn btn-ghost"
              href={behind.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {r.openDiscord} <Arrow />
            </a>
            <span className="meta">{r.replies(behind.replies.length)}</span>
          </>
        )}
      </footer>
      <ol className="road-replies">
        {behind?.replies.map((reply) => (
          <li key={reply.id}>
            <p className="road-facts">
              <By by={reply.by} />
              <time dateTime={new Date(reply.at).toISOString()}>{day(reply.at)}</time>
              {reply.edited && <span>{r.edited}</span>}
              <button
                type="button"
                className="link-button"
                onClick={() => confirm(r.eraseReply) && ask("erase", { message: reply.id })}
              >
                {r.erase}
              </button>
            </p>
            <p className="road-message">{reply.body}</p>
          </li>
        ))}
      </ol>
      {behind?.by.player && <p className="road-sync">{r.followsSite}</p>}
    </article>
  );
}

const Up = () => (
  <svg viewBox="0 0 12 8" aria-hidden="true">
    <path d="M1 7l5-5 5 5" />
  </svg>
);

// the ideas of a forum picked like songs, the one read beside them. `alone` is an idea's own page, which a phone
// shows without the list. what players wrote stays out of search results: no snippet here, no index there
export function Roadmap({
  kind,
  ideas: loadedIdeas,
  open: loadedOpen,
  picked: loadedPicked,
  alone = false,
  search,
}: {
  kind: Kind;
  ideas: IdeaRow[];
  open: Open;
  picked: Idea | null;
  alone?: boolean;
  search: RoadmapSearch;
}) {
  const t = useT();
  const r = t.roadmap;
  const { credential, openSignIn } = useSave();
  const navigate = useNavigate();
  const post = useRef<HTMLDialogElement>(null);
  const picks = useRef<HTMLElement>(null);
  const [said, setSaid] = useState("");
  const live = [topics.roadmap];
  const ideas = useLiveData({ path: ideasPath(kind), topics: live }, loadedIdeas);
  const open = useLiveData({ path: OPEN_IDEAS_PATH, topics: live }, loadedOpen);
  const picked = useLiveData(
    !!loadedPicked && { path: ideaPath(loadedPicked.id), topics: live },
    loadedPicked,
  );
  const signer = credential?.signer;
  // the vote's answer shows at once, the server pushes the same list after
  const [answered, setAnswered] = useState<string[]>();
  const listed = useLiveData(
    !!credential && { path: "/api/ideas/votes", topics: [topics.votes(credential.playerId)] },
    answered,
  );
  const mine = credential ? listed : undefined;
  // the count follows from the server, for everyone reading
  const vote = (id: string) => {
    if (!signer) return openSignIn.current?.();
    void import("../ideas-signed")
      .then((api) => api.voteIdea(signer, id, !mine?.includes(id)))
      .then(setAnswered, (error) => setSaid(`✗ ${errorText(error)}`));
  };
  // a pick keeps the list where it was scrolled to, but a phone opens the idea's page from its top
  const pickedId = picked?.id;
  useEffect(() => {
    if (pickedId && picks.current && getComputedStyle(picks.current).display === "none")
      scrollTo(0, 0);
  }, [pickedId]);
  const filter = (changed: RoadmapSearch) =>
    void navigate({ to: ".", search: { ...search, ...changed }, replace: true });
  const q = search.q?.toLowerCase();
  const found = ideas.filter(({ title }) => !q || title.toLowerCase().includes(q));
  const shown = found.filter(({ stage }) => !search.stage || stage === search.stage);
  return (
    <Page className={`mods-page roadmap${kind === "bugs" ? " bugs" : ""}${alone ? " alone" : ""}`}>
      <SignInDialog />
      {signer && <PostDialog ref={post} kind={kind} signer={signer} tell={setSaid} />}
      {alone && (
        <Link to={pathOf(kind)} search={search} className="road-back">
          <Arrow />
          {r.kinds[kind]}
        </Link>
      )}
      <div className="leaderboard-head">
        <h1>{r.title}</h1>
        <button
          type="button"
          className="btn"
          onClick={() => (signer ? post.current?.showModal() : openSignIn.current?.())}
        >
          {r.post[kind]} <Arrow />
        </button>
      </div>
      <div className="road-bar">
        <nav className="seg" aria-label={r.forum}>
          {KINDS.map((each) => (
            <Link
              key={each}
              to={pathOf(each)}
              className="seg-option"
              activeOptions={{ exact: true }}
              aria-current={each === kind ? "page" : undefined}
            >
              {r.kinds[each]}
              <small>{open[each]}</small>
            </Link>
          ))}
        </nav>
        <fieldset className="seg" aria-label={r.stage}>
          <button
            type="button"
            className="seg-option"
            aria-pressed={!search.stage}
            onClick={() => filter({ stage: undefined })}
          >
            {t.common.all}
          </button>
          {STAGES[kind].map((stage) => (
            <button
              key={stage}
              type="button"
              className="seg-option"
              aria-pressed={stage === search.stage}
              onClick={() => filter({ stage })}
            >
              {r.stages[stage]}
              <small>{found.filter((idea) => idea.stage === stage).length}</small>
            </button>
          ))}
        </fieldset>
        {/* uncontrolled, as the leaderboard's: the address follows what's typed */}
        <input
          className="field search-field"
          type="search"
          placeholder={r.search}
          aria-label={r.search}
          defaultValue={search.q}
          onChange={(event) => filter({ q: event.target.value || undefined })}
        />
      </div>
      <p className="warning" role="status" hidden={!said}>
        {said}
      </p>
      {ideas.length === 0 ? (
        <section className="panel">
          <p className="meta">{r.empty[kind]}</p>
        </section>
      ) : (
        <div className="road-select">
          <nav ref={picks} className="road-picks" aria-label={r.kinds[kind]} data-nosnippet>
            {shown.length === 0 && <p className="meta">{r.none}</p>}
            {shown.map((idea) => {
              const current = idea.id === picked?.id;
              return (
                <Link
                  key={idea.id}
                  to="/roadmap/$id"
                  params={{ id: idea.id }}
                  search={search}
                  resetScroll={false}
                  rel="nofollow"
                  className="road-pick"
                  aria-current={current ? "page" : undefined}
                >
                  {kind === "suggestions" && (
                    <span className={mine?.includes(idea.id) ? "pick-votes mine" : "pick-votes"}>
                      {idea.votes}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="pick-title">{idea.title}</span>
                  </span>
                  <span
                    className={
                      current ? `pick-stage stage-${idea.stage}` : `status stage-${idea.stage}`
                    }
                  >
                    {r.stages[idea.stage]}
                  </span>
                </Link>
              );
            })}
          </nav>
          {picked && (
            <IdeaPanel
              idea={picked}
              voted={!!mine?.includes(picked.id)}
              vote={() => vote(picked.id)}
              tell={setSaid}
            />
          )}
        </div>
      )}
    </Page>
  );
}

import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Button,
  ButtonLink,
  ChevronUp,
  cx,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogTitle,
  Empty,
  Field,
  FieldError,
  FieldLabel,
  Input,
  InputTextarea,
  Plate,
  Segment,
  Segments,
  Tabs,
  ToggleButton,
  toast,
} from "judgeline";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useFormat, useT } from "../i18n";
import { errorText } from "../i18n/errors";
import { ideaPath, ideasPath, OPEN_IDEAS_PATH, type RoadmapSearch } from "../ideas";
import { useLiveData } from "../live";
import type { Signer } from "../phigrospp";
import { tagOf } from "../plays";
import {
  type Behind,
  BODY,
  type Idea,
  type IdeaRow,
  KINDS,
  type Kind,
  type Open,
  STAGES,
  type Stage,
  stageInk,
  TITLE,
} from "../roadmap";
import { useSave } from "../save-context";
import { topics } from "../topics";
import { Page, PageHead } from "./chrome";
import { ToBack, ToTab, ToText } from "./links";
import { Facts, FOLLOWING } from "./mods";
import { SignInDialog } from "./phigrospp";
import { By, Count, Note, Section } from "./primitives";

const pathOf = (kind: Kind) => (kind === "bugs" ? "/roadmap/bugs" : "/roadmap");

// a stage wears one color wherever it shows
function stagePlate(kind: Kind, stage: Stage) {
  const [fill, color] = stageInk(kind, stage);
  return { "--plate": fill, color };
}

function StagePlate({ idea, className }: { idea: IdeaRow; className?: string }) {
  const t = useT();
  return (
    <Plate className={cx("font-medium", className)} style={stagePlate(idea.kind, idea.stage)}>
      {t.roadmap.stages[idea.stage]}
    </Plate>
  );
}

const STACKED = "grid-cols-1 *:col-start-1!";

function PostDialog({
  open,
  onClose,
  kind: first,
  signer,
}: {
  open: boolean;
  onClose: () => void;
  kind: Kind;
  signer: Signer;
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
      onClose();
      form.reset();
      if (id) await navigate({ to: "/roadmap/$id", params: { id } });
      else toast(r.form.pending);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog modal={open} onClose={onClose} closedby="any">
      <DialogHead>
        <DialogTitle>{r.post[kind]}</DialogTitle>
        <DialogClose aria-label={t.ppp.close} />
      </DialogHead>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(event.currentTarget);
        }}
      >
        <Segments aria-label={r.forum}>
          {KINDS.map((each) => (
            <Segment key={each} checked={each === kind} onChange={() => setKind(each)}>
              {r.kind[each]}
            </Segment>
          ))}
        </Segments>
        <Field className={STACKED}>
          <FieldLabel>{r.form.title}</FieldLabel>
          <Input name="title" required minLength={4} maxLength={TITLE} />
        </Field>
        <Field className={STACKED}>
          <FieldLabel>{r.form.body[kind]}</FieldLabel>
          <InputTextarea
            className="min-h-40"
            name="body"
            required
            minLength={10}
            maxLength={BODY}
          />
        </Field>
        <Note>{r.form.note(name)}</Note>
        {error && <FieldError>{error}</FieldError>}
        <DialogActions className="items-center justify-between">
          <span className="text-dim text-sm">{r.form.as(name)}</span>
          <Button type="submit" disabled={busy}>
            {r.form.submit[kind]}
            <ArrowRight className="size-5" />
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

const STEP = "plate flex items-baseline justify-between gap-2 whitespace-nowrap px-4 py-1.5";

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
    <ol
      className="mx-2 mt-2 grid gap-1 sm:auto-cols-fr sm:grid-flow-col"
      aria-label={t.roadmap.stage}
    >
      {idea.path.map(([stage, at]) => (
        <li key={at} className={`${STEP} font-medium`} style={stagePlate(idea.kind, stage)}>
          {t.roadmap.stages[stage]}
          <time className="font-normal text-sm" dateTime={new Date(at).toISOString()}>
            {format.date(at, { day: "numeric", month: "short" })}
          </time>
        </li>
      ))}
      {ahead.map((stage) => (
        <li key={stage} className={`${STEP} text-dim before:border before:border-line`}>
          {t.roadmap.stages[stage]}
        </li>
      ))}
    </ol>
  );
}

// what a player wrote, its lines kept
const Message = ({ children }: { children: ReactNode }) => (
  <p className="wrap-anywhere max-w-[66ch] whitespace-pre-wrap text-lg">{children}</p>
);

function IdeaPanel({
  idea,
  voted,
  vote,
  className,
}: {
  idea: Idea;
  voted: boolean;
  vote: () => void;
  className?: string;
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
    }).then((response) => response.ok || toast(`✗ ${response.status}`));
  const day = (at: number) => format.date(at, { day: "numeric", month: "short", year: "numeric" });
  return (
    <article
      data-nosnippet
      data-column
      // beside a long list it follows the reader down and scrolls its own replies
      className={cx(
        FOLLOWING,
        "grid animate-rise gap-3.5 bg-black/45 px-4 py-4 sm:px-7 sm:py-5",
        className,
      )}
    >
      <Facts>
        <StagePlate idea={idea} className="mx-1" />
        <span>{r.kind[idea.kind]}</span>
        <span>{r.posted(day(idea.path[0]![1]))}</span>
      </Facts>
      <h2 className="wrap-break-word text-3xl sm:text-4xl">{idea.title}</h2>
      {behind && (
        <Facts>
          {behind.by.player ? (
            <>
              <ToText to="/players/$id" params={{ id: behind.by.player }}>
                {behind.by.name}
              </ToText>
              <span className="text-sm">{r.fromSite}</span>
            </>
          ) : (
            <By by={behind.by} />
          )}
        </Facts>
      )}
      <Message>{idea.body}</Message>
      <Track idea={idea} />
      {admin && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-black/30 px-4 py-3">
          <span className="text-dim text-sm">{r.setStage}</span>
          {/* not radios: the arrows would send each stage they go over to Discord */}
          <div className="flex flex-wrap gap-1.5">
            {STAGES[idea.kind].map((stage) => (
              <ToggleButton
                key={stage}
                pressed={stage === idea.stage}
                onClick={() => ask("stage", { stage })}
              >
                {r.stages[stage]}
              </ToggleButton>
            ))}
          </div>
          <Button
            look="danger"
            className="ms-auto"
            onClick={() => confirm(r.eraseThread) && ask("erase", {})}
          >
            {r.erase}
          </Button>
        </div>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-3 px-1 empty:hidden">
        {idea.kind === "suggestions" && (
          <Button look={voted ? "white" : "glass"} aria-pressed={voted} onClick={vote}>
            <ChevronUp className="size-5" />
            {voted ? r.upvoted : r.upvote}
            <span>{idea.votes}</span>
          </Button>
        )}
        {behind && (
          <>
            <ButtonLink look="glass" href={behind.url} target="_blank" rel="noopener noreferrer">
              {r.openDiscord}
              <ArrowRight className="size-5" />
            </ButtonLink>
            <span className="text-dim">{r.replies(behind.replies.length)}</span>
          </>
        )}
      </div>
      {/* what was answered in the thread, oldest first */}
      {behind && behind.replies.length > 0 && (
        <ol className="grid gap-3.5 *:border-line *:border-t *:pt-3.5">
          {behind.replies.map((reply) => (
            <li key={reply.id}>
              <Facts>
                <By by={reply.by} />
                <time dateTime={new Date(reply.at).toISOString()}>{day(reply.at)}</time>
                {reply.edited && <span>{r.edited}</span>}
                <Button
                  look="glass"
                  className="ms-auto me-1 min-h-8 px-4 text-sm"
                  onClick={() => confirm(r.eraseReply) && ask("erase", { message: reply.id })}
                >
                  {r.erase}
                </Button>
              </Facts>
              <Message>{reply.body}</Message>
            </li>
          ))}
        </ol>
      )}
      {behind?.by.player && <Note className="border-line border-t pt-3.5">{r.followsSite}</Note>}
    </article>
  );
}

// a row of the list is picked like a song: the one read is a slab ending with its stage
function Pick({
  idea,
  current,
  mine,
  search,
}: {
  idea: IdeaRow;
  current: boolean;
  mine: boolean;
  search: RoadmapSearch;
}) {
  return (
    <Link
      to="/roadmap/$id"
      params={{ id: idea.id }}
      search={search}
      resetScroll={false}
      rel="nofollow"
      aria-current={current ? "page" : undefined}
      className={cx(
        "plate flex items-center gap-4 ps-5",
        current ? "plate-[rgb(0_0_0/0.72)] my-2 min-h-25" : "min-h-14 py-1.5 pe-4 hover:plate-fill",
      )}
    >
      {/* bugs aren't upvoted, their rows start with the title */}
      {idea.kind === "suggestions" && (
        <span
          className={cx(
            "w-6 shrink-0 text-end",
            current ? "text-xl" : !mine && "text-dim",
            mine && "font-semibold",
          )}
        >
          {idea.votes}
        </span>
      )}
      <span
        className={cx(
          "wrap-anywhere line-clamp-2 min-w-0 flex-1 leading-tight",
          current ? "text-xl sm:text-2xl" : "text-lg sm:text-xl",
        )}
      >
        {idea.title}
      </span>
      <StagePlate
        idea={idea}
        className={cx("shrink-0", current && "w-24 self-stretch text-base sm:w-34 sm:text-xl")}
      />
    </Link>
  );
}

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
  const [posting, setPosting] = useState(false);
  const picks = useRef<HTMLElement>(null);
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
      .then(setAnswered, (error) => toast(`✗ ${errorText(error)}`));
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
    <Page>
      <SignInDialog />
      {signer && (
        <PostDialog open={posting} onClose={() => setPosting(false)} kind={kind} signer={signer} />
      )}
      {alone && (
        <ToBack to={pathOf(kind)} search={search} className="mx-1 mb-4 lg:hidden">
          {r.kinds[kind]}
        </ToBack>
      )}
      <div className={cx(alone && "max-lg:hidden")}>
        <PageHead title={r.title}>
          <Button onClick={() => (signer ? setPosting(true) : openSignIn.current?.())}>
            {r.post[kind]}
            <ArrowRight className="size-5" />
          </Button>
        </PageHead>
        <div className="mb-4.5 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Tabs aria-label={r.forum} className="mx-2">
            {KINDS.map((each) => (
              <ToTab key={each} to={pathOf(each)} current={each === kind} className="max-sm:px-4">
                <span>
                  {r.kinds[each]}
                  <Count>{open[each]}</Count>
                </span>
              </ToTab>
            ))}
          </Tabs>
          <Segments aria-label={r.stage} className="gap-y-1.5">
            <Segment checked={!search.stage} onChange={() => filter({ stage: undefined })}>
              {t.common.all}
            </Segment>
            {STAGES[kind].map((stage) => (
              <Segment
                key={stage}
                checked={stage === search.stage}
                onChange={() => filter({ stage })}
              >
                <span>
                  {r.stages[stage]}
                  <Count>{found.filter((idea) => idea.stage === stage).length}</Count>
                </span>
              </Segment>
            ))}
          </Segments>
          {/* uncontrolled, as the leaderboard's: the address follows what's typed */}
          <Input
            className="ms-auto sm:w-70"
            type="search"
            placeholder={r.search}
            aria-label={r.search}
            defaultValue={search.q}
            onChange={(event) => filter({ q: event.target.value || undefined })}
          />
        </div>
      </div>
      {ideas.length === 0 ? (
        <Section>
          <Empty>{r.empty[kind]}</Empty>
        </Section>
      ) : (
        <div className="grid items-start gap-x-9 gap-y-4.5 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)]">
          <nav
            ref={picks}
            className={cx(
              "grid grid-cols-[minmax(0,1fr)] animate-rise bg-black/45 px-3 py-2 sm:px-5 sm:py-4",
              alone && "max-lg:hidden",
            )}
            aria-label={r.kinds[kind]}
            data-nosnippet
          >
            {shown.length === 0 && <Empty>{r.none}</Empty>}
            {shown.map((idea) => (
              <Pick
                key={idea.id}
                idea={idea}
                current={idea.id === picked?.id}
                mine={!!mine?.includes(idea.id)}
                search={search}
              />
            ))}
          </nav>
          {picked && (
            <IdeaPanel
              idea={picked}
              voted={!!mine?.includes(picked.id)}
              vote={() => vote(picked.id)}
              className={cx(!alone && "max-lg:hidden")}
            />
          )}
        </div>
      )}
    </Page>
  );
}

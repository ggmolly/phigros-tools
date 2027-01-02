import {
  Alert,
  Button,
  cx,
  Dialog,
  DialogText,
  DialogTitle,
  Input,
  Overlay,
  OverlayButton,
  OverlayPanel,
  Progress,
} from "judgeline";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Have, Side } from "../../coo";
import type { Link as EditorLink, LinkState } from "../../editor-link";
import type { DeskWindow } from "../../editor-pair";
import { useFormat, useLocale } from "../../i18n";
import { ToText } from "../links";
import { Note } from "../primitives";
import { useEditorT } from "./context";
import { Labeled, Pick, ROW, SMALL } from "./controls";

export const useLink = (link: EditorLink) => useSyncExternalStore(link.subscribe, () => link.state);

/** whether linked, and so whether this end hears the sound and may move the playhead */
export function linkedTo(state: LinkState, as: Side) {
  const linked = state.sync !== "idle";
  return {
    linked,
    hears: !linked || state.transport.sound === as,
    // the game's test play leads the window
    following: linked && as === "window" && state.transport.test,
  };
}

const TAG = "text-xl";

export function Pair({ link, as, signedIn }: { link: EditorLink; as: Side; signedIn: boolean }) {
  const t = useEditorT().pair;
  const state = useLink(link);
  const { desk, paired, sync, file, pin } = state;
  const panel = useRef<HTMLDivElement>(null);
  const asked = !paired && !!desk?.asked && desk.asked.window === desk.you;
  // the window asked for a PIN shows its field by itself
  useEffect(() => {
    // browsers without popovers show the panel in place, and don't know :popover-open
    const p = panel.current;
    if (asked && p?.showPopover && !p.matches(":popover-open")) p.showPopover();
  }, [asked]);
  const label = !desk
    ? t.pair
    : state.update && !paired
      ? t.outdated
      : asked
        ? t.typePin
        : as === "game" && pin
          ? `PIN ${pin}`
          : !paired
            ? as === "game"
              ? t.pair
              : t.windowTag(desk.you)
            : file
              ? t.receivingFile(Math.floor((100 * file.got) / file.size))
              : sync === "receiving"
                ? t.receiving
                : sync === "idle"
                  ? t.away
                  : t.paired;
  return (
    <Overlay>
      <OverlayButton look={paired || asked ? "white" : "glass"} className={cx(SMALL, "min-w-26")}>
        {label}
      </OverlayButton>
      <OverlayPanel ref={panel} className="max-h-[80dvh] w-96 max-w-[calc(100vw-2rem)] gap-3">
        {!signedIn ? (
          <p>
            {t.signedOut} <ToText to="/">{t.signIn}</ToText>
          </p>
        ) : (
          <Panel link={link} state={state} as={as} />
        )}
      </OverlayPanel>
    </Overlay>
  );
}

function Panel({ link, state, as }: { link: EditorLink; state: LinkState; as: Side }) {
  const t = useEditorT().pair;
  const { desk, error, paired, sync, transport, file, failed, big, update } = state;
  // "slow" and "budget" only refused one request, so the window stays
  const said = error && error in t.errors ? t.errors[error as keyof typeof t.errors] : undefined;
  const passing = error === "slow" || error === "budget";
  if (said && !passing) return <Alert className="text-sm">{said}</Alert>;
  if (!desk) return <Note>{t.connecting}</Note>;
  if (update && !paired) return <Alert className="text-sm">{t.update[update]}</Alert>;
  const named = (name?: string) => name || t.theSong;
  if (import.meta.env.DEV && as === "game" && !paired)
    return <GameSeat link={link} state={state} />;
  if (!paired) {
    const me = desk.windows.find((w) => w.tag === desk.you)!;
    const asked = desk.asked?.window === desk.you ? desk.asked : undefined;
    const [before, after] = t.thisWindow.split("{tag}");
    return (
      <>
        <p className={TAG}>
          {before}
          <b className="font-medium text-5xl leading-none">{desk.you}</b>
          {after}
        </p>
        <Seat window={me} game={!!desk.game} />
        {asked ? (
          <Pin link={link} tries={asked.tries} wrong={error === "pin"} />
        ) : (
          <>
            {error === "tries" && <Alert className="text-sm">{t.tries}</Alert>}
            {error === "expired" && <Alert className="text-sm">{t.expired}</Alert>}
            {passing && <Alert className="text-sm">{said}</Alert>}
            <p>{t.how}</p>
          </>
        )}
      </>
    );
  }
  const linked = sync !== "idle";
  const arriving =
    file &&
    t.arrivingFile(
      named(file.name),
      (file.got / 2 ** 20).toFixed(1),
      (file.size / 2 ** 20).toFixed(1),
    );
  return (
    <>
      <p className={TAG}>{as === "game" ? t.paired : t.with(desk.game?.name ?? "")}</p>
      {!linked && <Note>{t.waiting}</Note>}
      {sync === "receiving" && <Note>{t.arriving}</Note>}
      {linked && transport.test && as === "window" && <Note>{t.testing}</Note>}
      {file && (
        <>
          <Note>{arriving}</Note>
          <Progress className="mx-1" aria-label={arriving} value={file.got} max={file.size}>
            {Math.floor((100 * file.got) / file.size)}%
          </Progress>
        </>
      )}
      {failed && (
        <Alert className="text-sm">
          {failed.why === "none"
            ? t.fileNone(named(failed.name))
            : t.fileDamaged(named(failed.name))}
        </Alert>
      )}
      {big.length > 0 && <Note>{t.tooBig(big.map(named).join(", "))}</Note>}
      <div className={cx(ROW, "px-1")}>
        {linked && transport.sound !== as && (
          <Button onClick={() => link.transport({ hear: true })}>{t.hear}</Button>
        )}
        <Button look="glass" onClick={link.unpair}>
          {t.unpair}
        </Button>
      </div>
      {linked && transport.sound !== as && <Note>{t.soundThere}</Note>}
    </>
  );
}

function Seat({ window, game }: { window: DeskWindow; game: boolean }) {
  const t = useEditorT().pair;
  const locale = useLocale();
  const country =
    window.country && new Intl.DisplayNames([locale], { type: "region" }).of(window.country);
  return (
    <Note>
      {[window.name, window.ip, country].filter(Boolean).join(", ")}
      <br />
      {!game ? t.network.none : window.near ? t.network.near : t.network.far}
    </Note>
  );
}

// sent as soon as the fourth digit is typed
function Pin({ link, tries, wrong }: { link: EditorLink; tries: number; wrong: boolean }) {
  const t = useEditorT().pair;
  const [typed, setTyped] = useState("");
  return (
    <Labeled label={t.pin}>
      <Input
        className="h-12 w-32 text-center text-3xl tracking-[0.5rem]"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={4}
        autoFocus
        value={typed}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "").slice(0, 4);
          setTyped(digits.length === 4 ? "" : digits);
          if (digits.length === 4) link.pin(digits);
        }}
      />
      {wrong ? <Alert className="text-sm">{t.wrong(tries)}</Alert> : <Note>{t.left(tries)}</Note>}
    </Labeled>
  );
}

// the game's side, to try pairing with two windows in development
function GameSeat({ link, state }: { link: EditorLink; state: LinkState }) {
  const t = useEditorT().pair;
  const { desk, pin } = state;
  return (
    <>
      <p className={TAG}>{t.gameSeat}</p>
      {pin && <p className={TAG}>{pin}</p>}
      <ul className="grid gap-1 px-1">
        {desk!.windows.map((w) => (
          <li key={w.tag}>
            <Pick
              aside={[w.name, w.ip, w.near ? t.network.near : t.network.far].join(", ")}
              onClick={() => link.pair(w.tag)}
            >
              <b>{w.tag}</b>
            </Pick>
          </li>
        ))}
      </ul>
    </>
  );
}

// asks which project to edit and which version of it to keep, until one is answered
export function Questions({ link }: { link: EditorLink }) {
  const { question } = useLink(link);
  return (
    <Dialog modal={!!question} closedby="none" onCancel={(event) => event.preventDefault()}>
      {question && <Question link={link} question={question} />}
    </Dialog>
  );
}

function Question({
  link,
  question,
}: {
  link: EditorLink;
  question: NonNullable<LinkState["question"]>;
}) {
  const t = useEditorT();
  const format = useFormat();
  const q = t.pair[question.what];
  const choice = (side: Side, have: Have) => (
    <Button
      look="glass"
      className="flex-col items-start gap-0.5 px-7 py-2.5 text-start"
      onClick={() => link.keep(side)}
    >
      <span className="text-lg">{q[side]}</span>
      <span className="text-sm opacity-65">
        {have.name || t.list.untitled} · {t.list.notes(have.count)}
        {have.edited > 0 &&
          ` · ${t.list.edited(format.date(have.edited, { dateStyle: "medium" }))}`}
      </span>
      <span className="text-sm opacity-65">{q[`${side}Note`]}</span>
    </Button>
  );
  return (
    <>
      <DialogTitle>{q.title}</DialogTitle>
      <DialogText>{q.body}</DialogText>
      {choice("game", question.game)}
      {choice("window", question.window)}
    </>
  );
}

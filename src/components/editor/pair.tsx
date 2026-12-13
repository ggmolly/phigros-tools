import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Have, Side } from "../../coo";
import type { Link as EditorLink, LinkState } from "../../editor-link";
import type { DeskWindow } from "../../editor-pair";
import { useFormat, useLocale } from "../../i18n";
import { useEditorT } from "./context";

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

const PANEL = "editor-pair";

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
    <>
      <button
        type="button"
        className={paired || asked ? "btn editor-pair-button" : "btn btn-ghost editor-pair-button"}
        popoverTarget={PANEL}
      >
        {label}
      </button>
      <div ref={panel} id={PANEL} popover="auto" className="editor-pair-panel">
        {!signedIn ? (
          <p>
            {t.signedOut} <Link to="/">{t.signIn}</Link>
          </p>
        ) : (
          <Panel link={link} state={state} as={as} />
        )}
      </div>
    </>
  );
}

function Panel({ link, state, as }: { link: EditorLink; state: LinkState; as: Side }) {
  const t = useEditorT().pair;
  const { desk, error, paired, sync, transport, file, failed, big, update } = state;
  // "slow" and "budget" only refused one request, so the window stays
  const said = error && error in t.errors ? t.errors[error as keyof typeof t.errors] : undefined;
  const passing = error === "slow" || error === "budget";
  if (said && !passing) return <p className="warning">{said}</p>;
  if (!desk) return <p className="meta">{t.connecting}</p>;
  if (update && !paired) return <p className="warning">{t.update[update]}</p>;
  const named = (name?: string) => name || t.theSong;
  if (import.meta.env.DEV && as === "game" && !paired)
    return <GameSeat link={link} state={state} />;
  if (!paired) {
    const me = desk.windows.find((w) => w.tag === desk.you)!;
    const asked = desk.asked?.window === desk.you ? desk.asked : undefined;
    const [before, after] = t.thisWindow.split("{tag}");
    return (
      <>
        <p className="editor-pair-tag">
          {before}
          <b>{desk.you}</b>
          {after}
        </p>
        <Seat window={me} game={!!desk.game} />
        {asked ? (
          <Pin link={link} tries={asked.tries} wrong={error === "pin"} />
        ) : (
          <>
            {error === "tries" && <p className="warning">{t.tries}</p>}
            {error === "expired" && <p className="warning">{t.expired}</p>}
            {passing && <p className="warning">{said}</p>}
            <p>{t.how}</p>
          </>
        )}
      </>
    );
  }
  const linked = sync !== "idle";
  return (
    <>
      <p className="editor-pair-tag">{as === "game" ? t.paired : t.with(desk.game?.name ?? "")}</p>
      {!linked && <p className="meta">{t.waiting}</p>}
      {sync === "receiving" && <p className="meta">{t.arriving}</p>}
      {linked && transport.test && as === "window" && <p className="meta">{t.testing}</p>}
      {file && (
        <label className="editor-field">
          <span className="meta">
            {t.arrivingFile(
              named(file.name),
              (file.got / 2 ** 20).toFixed(1),
              (file.size / 2 ** 20).toFixed(1),
            )}
          </span>
          <progress value={file.got} max={file.size} />
        </label>
      )}
      {failed && (
        <p className="warning">
          {failed.why === "none"
            ? t.fileNone(named(failed.name))
            : t.fileDamaged(named(failed.name))}
        </p>
      )}
      {big.length > 0 && <p className="meta">{t.tooBig(big.map(named).join(", "))}</p>}
      <div className="editor-pair-actions">
        {linked && transport.sound !== as && (
          <button type="button" className="btn" onClick={() => link.transport({ hear: true })}>
            {t.hear}
          </button>
        )}
        <button type="button" className="btn btn-ghost" onClick={link.unpair}>
          {t.unpair}
        </button>
      </div>
      {linked && transport.sound !== as && <p className="meta">{t.soundThere}</p>}
    </>
  );
}

function Seat({ window, game }: { window: DeskWindow; game: boolean }) {
  const t = useEditorT().pair;
  const locale = useLocale();
  const country =
    window.country && new Intl.DisplayNames([locale], { type: "region" }).of(window.country);
  return (
    <p className="meta">
      {[window.name, window.ip, country].filter(Boolean).join(", ")}
      <br />
      {!game ? t.network.none : window.near ? t.network.near : t.network.far}
    </p>
  );
}

// sent as soon as the fourth digit is typed
function Pin({ link, tries, wrong }: { link: EditorLink; tries: number; wrong: boolean }) {
  const t = useEditorT().pair;
  const [typed, setTyped] = useState("");
  return (
    <label className="editor-field">
      <span className="field-label">{t.pin}</span>
      <input
        className="field editor-pin"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={4}
        // biome-ignore lint/a11y/noAutofocus: the panel opens because the game asked for this PIN.
        autoFocus
        value={typed}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "").slice(0, 4);
          setTyped(digits.length === 4 ? "" : digits);
          if (digits.length === 4) link.pin(digits);
        }}
      />
      <span className={wrong ? "warning" : "meta"}>{wrong ? t.wrong(tries) : t.left(tries)}</span>
    </label>
  );
}

// the game's side, to try pairing with two windows in development
function GameSeat({ link, state }: { link: EditorLink; state: LinkState }) {
  const t = useEditorT().pair;
  const { desk, pin } = state;
  return (
    <>
      <p className="editor-pair-tag">{t.gameSeat}</p>
      {pin && <p className="editor-pair-tag num">{pin}</p>}
      <ul className="editor-pair-windows">
        {desk!.windows.map((w) => (
          <li key={w.tag}>
            <button type="button" className="editor-pick" onClick={() => link.pair(w.tag)}>
              <b>{w.tag}</b>
              <span className="meta">
                {[w.name, w.ip, w.near ? t.network.near : t.network.far].join(", ")}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

// asks which project to edit and which version of it to keep, until one is answered
export function Questions({ link }: { link: EditorLink }) {
  const { question } = useLink(link);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    if (question && !d.open) d.showModal();
    if (!question && d.open) d.close();
  }, [question]);
  return (
    <dialog
      ref={dialog}
      closedby="none"
      aria-labelledby="pair-question"
      onCancel={(event) => event.preventDefault()}
    >
      {question && <Question link={link} question={question} />}
    </dialog>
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
    <button type="button" className="editor-choice" onClick={() => link.keep(side)}>
      <b>{q[side]}</b>
      <span className="meta">
        {have.name || t.list.untitled} · {t.list.notes(have.count)}
        {have.edited > 0 &&
          ` · ${t.list.edited(format.date(have.edited, { dateStyle: "medium" }))}`}
      </span>
      <span className="meta">{q[`${side}Note`]}</span>
    </button>
  );
  return (
    <>
      <h2 id="pair-question">{q.title}</h2>
      <p className="meta">{q.body}</p>
      <div className="editor-choices">
        {choice("game", question.game)}
        {choice("window", question.window)}
      </div>
    </>
  );
}

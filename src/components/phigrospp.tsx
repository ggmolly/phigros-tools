import {
  ArrowRight,
  Bar,
  Button,
  cx,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogText,
  DialogTitle,
  FieldError,
  FieldLabel,
  Icon,
  Input,
  InputTextarea,
  Plate,
} from "judgeline";
import { useEffect, useRef, useState } from "react";
import { Rich, useFormat, useT } from "../i18n";
import { errorText } from "../i18n/errors";
import { useLiveData } from "../live";
import type { Device } from "../phigrospp";
import { useSave } from "../save-context";
import type { Credential } from "../store";
import { topics } from "../topics";
import { DATE_TIME, Note, RemoveButton, Section } from "./primitives";

// a code as the game's key caps, in two groups of four. the one at `next` is lit while it's typed
function KeyCaps({ code, next }: { code: string; next?: number }) {
  return (
    <span aria-hidden="true" className="flex gap-2 px-1.5 text-[clamp(1.25rem,6.4vw,2.125rem)]">
      {Array.from({ length: 8 }, (_, at) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: a code's letters never move
          key={at}
          className={cx(
            "plate min-h-[1.6em] flex-[0_1_3.25rem] animate-pop stagger plate-[rgb(255_255_255/0.12)] text-center font-medium leading-[1.6] nth-5:ms-[2.5%]",
            at === next &&
              "group-focus-within:plate-[rgb(255_255_255/0.24)] group-focus-within:before:outline-2 group-focus-within:before:outline-glow",
          )}
        >
          {code[at]}
        </span>
      ))}
    </span>
  );
}

export function SignInDialog() {
  const { openSignIn, signIn } = useSave();
  const [open, setOpen] = useState(false);
  const [phrase, setPhrase] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [value, setValue] = useState("");
  const t = useT();
  useEffect(() => {
    openSignIn.current = () => {
      setError("");
      setOpen(true);
    };
  }, [openSignIn]);
  async function submit() {
    setBusy(true);
    setError("");
    try {
      await signIn(phrase ? { phrase: value.trim() } : { code: value.trim() });
      setOpen(false);
      setValue("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const code = value.replace(/\W/g, "").toUpperCase();
  return (
    <Dialog id="signInDialog" modal={open} onClose={() => setOpen(false)} closedby="any">
      <DialogHead>
        <DialogTitle>{phrase ? t.ppp.phraseTitle : t.ppp.signInTitle}</DialogTitle>
        <DialogClose aria-label={t.ppp.close} />
      </DialogHead>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {phrase ? (
          <DialogText>
            <Rich text={t.ppp.phraseText} />
          </DialogText>
        ) : (
          <ol className="grid list-decimal gap-2 ps-5">
            <li>
              <Rich text={t.ppp.signInStep1} />
            </li>
            <li>{t.ppp.signInStep2}</li>
          </ol>
        )}
        <FieldLabel htmlFor="sign-in-value" className="text-dim text-sm">
          {phrase ? t.ppp.phrase : t.ppp.code}
        </FieldLabel>
        {phrase ? (
          <InputTextarea
            id="sign-in-value"
            required
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        ) : (
          // one hidden input takes typing and paste for all the key caps
          <div className="group relative">
            <input
              id="sign-in-value"
              required
              maxLength={9}
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="absolute inset-0 z-1 w-full cursor-text text-base opacity-0"
            />
            <KeyCaps code={code} next={Math.min(code.length, 7)} />
          </div>
        )}
        {phrase && <Note>{t.ppp.phraseNote}</Note>}
        {error && <FieldError className="text-base">{error}</FieldError>}
        <DialogActions className="items-center justify-between pt-4">
          <Button
            look="glass"
            onClick={() => {
              setPhrase(!phrase);
              setValue("");
            }}
          >
            {phrase ? t.ppp.useCode : t.ppp.usePhrase}
          </Button>
          <Button type="submit" className="ms-auto" disabled={busy}>
            {busy ? t.ppp.signingIn : t.ppp.signIn} <ArrowRight className="size-5" />
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export function DevicesPanel({ credential }: { credential: Credential }) {
  const { fail, signOut } = useSave();
  const t = useT();
  const format = useFormat();
  const devices = useLiveData<Device[] | undefined>(
    { path: "/api/devices", topics: [topics.player(credential.playerId)] },
    undefined,
  );
  const [invite, setInvite] = useState<{ code: string; expires: number }>();
  const [editing, setEditing] = useState<string>();
  const known = useRef(0);
  // a device joining closes the invite
  useEffect(() => {
    if (!devices) return;
    if (known.current && devices.length > known.current) setInvite(undefined);
    known.current = devices.length;
  }, [devices]);
  async function addDevice() {
    const ppp = await import("../phigrospp");
    setInvite(await ppp.request(credential.signer!, "POST", "/api/invite"));
  }
  async function rename(device: Device, name: string) {
    setEditing(undefined);
    if (name.trim() === device.name) return;
    const ppp = await import("../phigrospp");
    await ppp.request(
      credential.signer!,
      "PATCH",
      "/api/devices",
      JSON.stringify({ key: device.key, name }),
    );
  }
  async function remove(device: Device) {
    if (!confirm(t.ppp.removeConfirm(device.name))) return;
    const ppp = await import("../phigrospp");
    await ppp.request(credential.signer!, "DELETE", "/api/devices", device.key);
  }
  return (
    <Section
      aria-label={t.ppp.devicesTitle}
      title={t.ppp.devicesTitle}
      end={
        <Button onClick={() => void addDevice().catch(fail)}>
          {t.ppp.addDevice} <ArrowRight className="size-5" />
        </Button>
      }
    >
      {invite && (
        <div className="mb-4 grid gap-2 bg-black/40 px-5 py-4">
          <p role="img" aria-label={invite.code.replace(/(.{4})/, "$1 ")}>
            <KeyCaps code={invite.code} />
          </p>
          <p className="text-dim">
            <Rich text={t.ppp.addDeviceText} />
          </p>
        </div>
      )}
      <ul className="grid grid-cols-1 gap-2 px-2">
        {devices?.map((device) => (
          <li key={device.key} className="animate-slide-in stagger">
            <Bar
              className={cx(
                "min-h-16 flex-wrap justify-end gap-x-4 gap-y-2 px-6 py-2",
                device.you && "plate-[rgb(255_255_255/0.18)]",
              )}
            >
              <span className="grid min-w-0 flex-[1_1_16rem] grid-cols-1">
                {editing === device.key ? (
                  <Input
                    className="w-90 max-w-full"
                    autoFocus
                    defaultValue={device.name}
                    placeholder={device.name}
                    aria-label={t.ppp.rename}
                    maxLength={64}
                    onKeyDown={(e) => {
                      // keys that drive an IME aren't ours; Safari only tells them by keyCode 229
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                      if (e.key === "Enter") e.currentTarget.blur();
                      if (e.key === "Escape") setEditing(undefined);
                    }}
                    onBlur={(e) => void rename(device, e.currentTarget.value).catch(fail)}
                  />
                ) : (
                  <span className="flex flex-wrap items-center gap-x-3 text-lg">
                    <span className="wrap-anywhere min-w-0">{device.name}</span>
                    {device.you && (
                      <Plate className="plate-white text-ink text-xs">{t.ppp.thisBrowser}</Plate>
                    )}
                  </span>
                )}
                <span className="text-dim text-sm">
                  {[
                    device.seen > 0 && t.ppp.seen(format.date(device.seen, DATE_TIME)),
                    t.ppp.added(format.date(device.added)),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {device.you ? (
                <Button
                  look="glass"
                  onClick={() => confirm(t.ppp.signOutConfirm) && void signOut()}
                >
                  {t.ppp.signOut}
                </Button>
              ) : (
                <RemoveButton onClick={() => void remove(device).catch(fail)}>
                  {t.ppp.remove}
                </RemoveButton>
              )}
              <Button
                look="glass"
                className="px-4.5"
                aria-label={t.ppp.rename}
                title={t.ppp.rename}
                onClick={() => setEditing(device.key)}
              >
                <Icon strokeWidth={2} className="size-4.5">
                  <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
                </Icon>
              </Button>
            </Bar>
          </li>
        ))}
      </ul>
    </Section>
  );
}

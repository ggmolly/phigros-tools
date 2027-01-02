import { Button, Cover, cx, FieldError, FieldLabel, Input, Setting } from "judgeline";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { gameFile } from "../game";
import { errorText } from "../i18n/errors";
import { type PlayerName, tagNumber } from "../plays";
import { useSave } from "../save-context";
import { Avatar } from "./primitives";

interface Linked {
  player: PlayerName;
  rks: number;
  rank: number | null;
  song: string | null;
  linked: string | null;
  asking: { id: string; name: string; avatar: string | null } | null;
}

// the page is English only, as the bot
export const LINK = {
  title: "Link Discord",
  description: "Link your Discord account to your phigros.tools profile.",
};

const clean = (code: string) => code.replace(/\W/g, "").toUpperCase();

// an account without a picture shows one of Discord's defaults, picked from its id as Discord does
const discordAvatar = ({ id, avatar }: { id: string; avatar: string | null }) =>
  avatar
    ? `https://cdn.discordapp.com/avatars/${id}/${avatar}.png?size=128`
    : `https://cdn.discordapp.com/embed/avatars/${(BigInt(id) >> 22n) % 6n}.png`;

const TEXT = "max-w-[40ch] text-dim";

function Title({ children }: { children: ReactNode }) {
  return <h1 className="wrap-anywhere font-medium text-3xl leading-tight">{children}</h1>;
}

// /link of the public Discord bot: its code comes after the #, which never reaches the server, or is typed here
export function Link() {
  const { credential, storageReady, openSignIn } = useSave();
  // undefined until the hash is read, so the page asks once with the code it came with
  const [code, setCode] = useState<string>();
  const [state, setState] = useState<Linked>();
  const [asked, ask] = useState(0);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const read = useRef(false);
  const signer = credential?.signer;
  useEffect(() => {
    if (!storageReady || read.current) return;
    read.current = true;
    setCode(clean(location.hash.slice(1)));
    history.replaceState(null, "", location.pathname);
  }, [storageReady]);
  // ../phigrospp holds the recovery words, so it's loaded once needed as DevicesPanel does
  // an answer to a code typed since is dropped, it would hide who asks with the newer one
  // biome-ignore lint/correctness/useExhaustiveDependencies: `asked` asks again after approving or unlinking
  useEffect(() => {
    if (!signer || code === undefined || (code && code.length !== 8)) return;
    let current = true;
    import("../phigrospp")
      .then((ppp) => ppp.request<Linked>(signer, "POST", "/api/link", code))
      .then(
        (found) => current && setState(found),
        (e) => current && setError(errorText(e)),
      );
    return () => {
      current = false;
    };
  }, [signer, code, asked]);
  async function act(method: "PUT" | "DELETE") {
    setError("");
    try {
      const ppp = await import("../phigrospp");
      const { linked } = await ppp.request<{ linked: string | null }>(
        signer!,
        method,
        "/api/link",
        code ?? "",
      );
      setDone(linked ?? "");
      setCode("");
      ask((n) => n + 1);
    } catch (e) {
      setError(errorText(e));
    }
  }
  const player = state?.player;
  const asking = state?.asking;
  return (
    <section
      className={cx(
        "grid animate-rise bg-glass",
        player ? "min-h-136 md:grid-cols-[1.25fr_1fr]" : "mx-auto mt-16 max-w-160",
      )}
    >
      {player && (
        <div className="relative min-h-64 overflow-hidden after:absolute after:inset-0 after:bg-linear-to-t after:from-black/80 after:via-55% after:via-black/30 after:to-black/15 md:[clip-path:polygon(0_0,100%_0,calc(100%-8.5rem)_100%,0_100%)]">
          {state.song && (
            <img
              src={gameFile(`/covers/${state.song}.avif`)}
              alt=""
              className="absolute inset-0 size-full object-cover"
            />
          )}
          <div className="absolute start-5 bottom-5 z-1 flex items-center gap-5 md:start-10 md:bottom-9">
            <Cover className="size-16 md:size-22">
              <Avatar name={player.avatar} />
            </Cover>
            <div>
              <h2 className="wrap-anywhere font-medium text-3xl leading-tight md:text-4xl">
                {player.name}
                <span className="font-normal text-dim">#{tagNumber(player.number)}</span>
              </h2>
              <p className="text-lg">
                RKS {state.rks.toFixed(2)}
                {state.rank && `, #${state.rank}`}
              </p>
            </div>
          </div>
        </div>
      )}
      <div
        className={cx(
          "grid content-center justify-items-start gap-5 px-5 py-8 md:py-12 md:pe-14",
          player ? "md:ps-4" : "md:ps-14",
        )}
      >
        {!signer ? (
          <>
            <Title>{LINK.title}</Title>
            <p className={TEXT}>Sign in to the profile you want the bot to show.</p>
            <Button className="px-11 text-lg" onClick={() => openSignIn.current?.()}>
              Sign in
            </Button>
          </>
        ) : asking ? (
          <>
            <div className="flex items-center gap-4 text-2xl">
              <img
                src={discordAvatar(asking)}
                alt=""
                width={56}
                height={56}
                className="rounded-full"
              />
              <b>{asking.name}</b>
            </div>
            <Title>wants to see this profile on Discord</Title>
            <p className={TEXT}>
              Their /b30, /profile and /heatmap will show this profile. Nothing on it can be changed
              from Discord, and /unlink undoes it.
            </p>
            <Button className="px-11 text-lg" onClick={() => void act("PUT")}>
              Approve
            </Button>
          </>
        ) : done ? (
          <>
            <Title>Linked to {done}</Title>
            <p className={TEXT}>Back on Discord, try /b30.</p>
          </>
        ) : (
          <>
            {state?.linked ? (
              <>
                <Title>Linked to {state.linked}</Title>
                <p className={TEXT}>The bot shows this profile for that Discord account.</p>
                <Button className="px-11 text-lg" onClick={() => void act("DELETE")}>
                  Unlink
                </Button>
              </>
            ) : (
              <>
                <Title>{LINK.title}</Title>
                <p className={TEXT}>Type the code /link gave you on Discord.</p>
                <Setting className="w-full">
                  <FieldLabel>Code</FieldLabel>
                  <Input
                    className="w-64"
                    value={code ?? ""}
                    maxLength={9}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    onChange={(e) => setCode(clean(e.currentTarget.value))}
                  />
                </Setting>
              </>
            )}
            {code?.length === 8 && state && (
              <FieldError className="text-base">
                This code doesn't work: it was already used or is older than 10 minutes. Ask for a
                new one.
              </FieldError>
            )}
          </>
        )}
        <p role="status" className="text-red" hidden={!error}>
          {error}
        </p>
      </div>
    </section>
  );
}

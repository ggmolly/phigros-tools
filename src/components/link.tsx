import { useEffect, useRef, useState } from "react";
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
    <section className="link-screen">
      {player && (
        <div className="link-art">
          {state.song && <img src={gameFile(`/covers/${state.song}.avif`)} alt="" />}
          <div className="link-who">
            <Avatar className="link-avatar" name={player.avatar} />
            <div>
              <h2>
                {player.name}
                <span>#{tagNumber(player.number)}</span>
              </h2>
              <p>
                RKS {state.rks.toFixed(2)}
                {state.rank && `, #${state.rank}`}
              </p>
            </div>
          </div>
        </div>
      )}
      <div className="link-side">
        {!signer ? (
          <>
            <h1>{LINK.title}</h1>
            <p>Sign in to the profile you want the bot to show.</p>
            <button type="button" className="btn" onClick={() => openSignIn.current?.()}>
              Sign in
            </button>
          </>
        ) : asking ? (
          <>
            <div className="link-asking">
              <img src={discordAvatar(asking)} alt="" width={56} height={56} />
              <b>{asking.name}</b>
            </div>
            <h1>wants to see this profile on Discord</h1>
            <p>
              Their /b30, /profile and /heatmap will show this profile. Nothing on it can be changed
              from Discord, and /unlink undoes it.
            </p>
            <button type="button" className="btn" onClick={() => void act("PUT")}>
              Approve
            </button>
          </>
        ) : done ? (
          <>
            <h1>Linked to {done}</h1>
            <p>Back on Discord, try /b30.</p>
          </>
        ) : (
          <>
            {state?.linked ? (
              <>
                <h1>Linked to {state.linked}</h1>
                <p>The bot shows this profile for that Discord account.</p>
                <button type="button" className="btn" onClick={() => void act("DELETE")}>
                  Unlink
                </button>
              </>
            ) : (
              <>
                <h1>{LINK.title}</h1>
                <p>Type the code /link gave you on Discord.</p>
                <label className="link-code">
                  <span className="field-label">Code</span>
                  <input
                    className="field"
                    value={code ?? ""}
                    maxLength={9}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    onChange={(e) => setCode(clean(e.currentTarget.value))}
                  />
                </label>
              </>
            )}
            {code?.length === 8 && state && (
              <p className="negative">
                This code doesn't work: it was already used or is older than 10 minutes. Ask for a
                new one.
              </p>
            )}
          </>
        )}
        <p role="status" className="negative" hidden={!error}>
          {error}
        </p>
      </div>
    </section>
  );
}

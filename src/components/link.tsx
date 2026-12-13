import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n";
import { errorText } from "../i18n/errors";
import { useSave } from "../save-context";

interface Linked {
  profile: string;
  linked: string | null;
  asking: { id: string; name: string; avatar: string | null } | null;
}

const clean = (code: string) => code.replace(/\W/g, "").toUpperCase();

// /link of the public Discord bot: its code comes after the #, which never reaches the server, or is typed here
export function Link() {
  const { credential, storageReady, openSignIn } = useSave();
  const t = useT();
  const [code, setCode] = useState("");
  const [state, setState] = useState<Linked>();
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
  useEffect(() => {
    if (!signer || (code && code.length !== 8)) return;
    import("../phigrospp")
      .then((ppp) => ppp.request<Linked>(signer, "POST", "/api/link", code))
      .then(setState, (e) => setError(errorText(e)));
  }, [signer, code]);
  async function act(method: "PUT" | "DELETE") {
    setError("");
    try {
      const ppp = await import("../phigrospp");
      const { linked } = await ppp.request<{ linked: string | null }>(
        signer!,
        method,
        "/api/link",
        code,
      );
      if (method === "PUT") setDone(t.link.done(linked!));
      setCode("");
      setState(await ppp.request<Linked>(signer!, "POST", "/api/link", ""));
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <section className="panel">
      <div className="panel-head">
        <h1 className="panel-title">{t.link.title}</h1>
      </div>
      <p className="meta">{t.link.description}</p>
      {!signer ? (
        <>
          <p>{t.link.signIn}</p>
          <button type="button" className="btn" onClick={() => openSignIn.current?.()}>
            {t.ppp.signIn}
          </button>
        </>
      ) : (
        <>
          <div className="link-code">
            <label htmlFor="link-code" className="field-label">
              {t.link.code}
            </label>
            <input
              id="link-code"
              className="field"
              value={code}
              maxLength={9}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              onChange={(e) => {
                setDone("");
                setCode(clean(e.currentTarget.value));
              }}
            />
          </div>
          {state?.asking ? (
            <div className="panel-head">
              {state.asking.avatar && (
                <img
                  src={`https://cdn.discordapp.com/avatars/${state.asking.id}/${state.asking.avatar}.png?size=64`}
                  alt=""
                  width={32}
                  height={32}
                />
              )}
              <p>{t.link.ask(state.asking.name, state.profile)}</p>
              <button type="button" className="btn" onClick={() => void act("PUT")}>
                {t.link.approve}
              </button>
            </div>
          ) : (
            code.length === 8 && !done && state && <p className="negative">{t.errors.pppNoCode}</p>
          )}
          {done && <p role="status">{done}</p>}
          {state?.linked && !state.asking && (
            <div className="panel-head">
              <p>{t.link.linked(state.linked)}</p>
              <button type="button" className="btn" onClick={() => void act("DELETE")}>
                {t.link.unlink}
              </button>
            </div>
          )}
        </>
      )}
      <p role="status" className="negative" hidden={!error}>
        {error}
      </p>
    </section>
  );
}

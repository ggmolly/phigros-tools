import { useNavigate, useParams } from "@tanstack/react-router";
import { createContext, type RefObject, use, useEffect, useRef, useState } from "react";
import type { SaveDocumentV1 } from "./document";
import { getHome, type Home } from "./home";
import { useT } from "./i18n";
import { errorText } from "./i18n/errors";
import { useLive } from "./live";
import { calculateRanking } from "./metrics";
import { recordLines } from "./modules";
import { applyPalette } from "./palettes";
import type { Me, Signer } from "./phigrospp";
import { type Credential, deleteCredential, listCredentials, saveCredential } from "./store";
import { topics } from "./topics";

export type Loaded = { document: SaveDocumentV1; playerId: string };

/** Anything thrown, as text in the page's language (see AppError). */
export const message = (error: unknown) => errorText(error);

interface SaveContextValue {
  /** The signed-in profile's save, as their game last uploaded it. */
  loaded?: Loaded;
  /** The chart selected on Overview (`songId:LEVEL`); its song tints the background on every page. */
  chartKey: string;
  setChartKey: (value: string) => void;
  /** This browser's key on its Phigros++ profile, once storage is read. */
  credential?: Credential;
  log: string;
  storageReady: boolean;
  /** The Phigros++ profile this browser is signed in to: the page's cookie until storage is read, then its key. */
  account?: string;
  /** That profile's save and public page as the server rendered them with the page, then as they change. */
  home: Home | null;
  /** Opens the Phigros++ sign-in (set by <SignInDialog>). */
  openSignIn: RefObject<(() => void) | undefined>;
  say: (text: string) => void;
  /** Says why something failed. */
  fail: (error: unknown) => void;
  /** Signs this browser in to a Phigros++ profile with a code or the recovery phrase, then opens its save. */
  signIn: (how: { code: string } | { phrase: string }) => Promise<void>;
  signOut: (credential: Credential) => Promise<void>;
  /**
   * Puts a save rebuilt on the site on a Phigros++ profile, its records declared: the signed-in one, whose game offers
   * it, or a new one made from a recovery phrase's seed, whose save it becomes.
   */
  publish: (document: SaveDocumentV1, create?: { name: string; seed: Uint8Array }) => Promise<void>;
}

const SaveContext = createContext<SaveContextValue | undefined>(undefined);

/** What every page shares: the signed-in profile, its save, and the sign-in dialog. */
export function useSave(): SaveContextValue {
  const value = use(SaveContext);
  if (!value) throw new Error("useSave() must be used within <SaveProvider>");
  return value;
}

const firstChart = (home: Home | null) =>
  (home?.document && calculateRanking(home.document).charts[0]?.key) ?? "";

export function SaveProvider({
  children,
  home: rendered,
}: {
  children: React.ReactNode;
  home: Home | null;
}) {
  const t = useT();
  const navigate = useNavigate();
  // a signed-in Phigros++ player's page renders with their save on the server (see getHome)
  const [home, setHome] = useState(rendered);
  const [chartKey, setChartKey] = useState(() => firstChart(rendered));
  const { id: pageSong } = useParams({ strict: false });
  const accentSong = pageSong ?? chartKey.slice(0, chartKey.lastIndexOf(":"));
  const [credential, setCredential] = useState<Credential>();
  const [log, setLog] = useState("");
  const [storageReady, setStorageReady] = useState(false);
  const account = storageReady ? credential?.playerId : home?.id;
  const loaded =
    home?.document && account === home.id
      ? { document: home.document, playerId: home.id }
      : undefined;
  const openSignIn = useRef<() => void>(undefined);
  const say = (text: string) => setLog(text);
  const fail = (error: unknown) => say(`✗ ${message(error)}`);
  // biome-ignore lint/correctness/useExhaustiveDependencies: mount-only effect; say isn't wrapped in useCallback (the project relies on the React Compiler instead), so listing it would re-run this every render.
  useEffect(() => {
    // a Phigros++ player signed in before the cookie existed gets it, a cookie whose key this browser no longer has
    // is forgotten
    void listCredentials()
      .then(async (list) => {
        const signedIn = list.find((c) => c.signer);
        setCredential(signedIn);
        if (!signedIn && rendered) {
          await fetch("/api/session", { method: "DELETE" });
          setHome(null);
        }
        if (signedIn && rendered?.id !== signedIn.playerId) await startSession(signedIn);
      })
      .catch((error) => say(`✗ ${t.save.storageUnavailable(message(error))}`))
      .finally(() => setStorageReady(true));
  }, []);
  useEffect(() => {
    if (!accentSong) {
      applyPalette(undefined);
      return;
    }
    let current = true; // a slower import for an earlier song mustn't overwrite this one
    void import("./song-palettes").then(({ songPalette }) => {
      if (current) applyPalette(songPalette(accentSong));
    });
    return () => {
      current = false;
    };
  }, [accentSong]);

  // the save the profile's game uploads replaces the one shown
  useLive([account && topics.player(account)], (event) => {
    if (event === "save") void getHome().then(setHome, fail);
  });
  /** The cookie the signed-in player's pages render with (server/session.ts), and what they render with it. */
  async function startSession(signedIn: Credential) {
    const ppp = await import("./phigrospp");
    await ppp.request(signedIn.signer!, "POST", "/api/session");
    const next = await getHome();
    setHome(next);
    setChartKey(firstChart(next));
  }
  /** This browser's new key on a profile is remembered, and the profile's save opens. */
  async function joined({ signer, me }: { signer: Signer; me: Me }) {
    const signedIn = { playerId: me.id, nickname: me.name, signer };
    await saveCredential(signedIn);
    setCredential(signedIn);
    await startSession(signedIn);
  }
  async function signIn(how: { code: string } | { phrase: string }) {
    const ppp = await import("./phigrospp");
    await joined(
      "code" in how ? await ppp.redeem(how.code) : await ppp.signInWithPhrase(how.phrase),
    );
  }
  async function signOut(signedIn: Credential) {
    const ppp = await import("./phigrospp");
    const signer = signedIn.signer!;
    // the server forgets this browser's key too, it's only kept here otherwise
    await ppp.call(signer, "DELETE", "/api/devices", signer.public.toHex()).catch(() => undefined);
    await fetch("/api/session", { method: "DELETE" });
    await deleteCredential(signedIn.playerId);
    setCredential(undefined);
    setHome(null);
    void navigate({ to: "/" });
  }
  async function publish(document: SaveDocumentV1, create?: { name: string; seed: Uint8Array }) {
    const ppp = await import("./phigrospp");
    const { buildSave } = await import("./save");
    const save = ppp.pack(await buildSave(document));
    const signer = create ? await ppp.seedSigner(create.seed) : credential!.signer!;
    const put = (path: string, body: Uint8Array | string) => ppp.request(signer, "PUT", path, body);
    if (create) {
      const { intro, avatar, background } = document.profile!;
      await put("/api/profile", JSON.stringify({ name: create.name, intro, avatar, background }));
    }
    // declared first: a save loaded without it would send its records as the game's own
    await put("/api/declared", recordLines(document.songs));
    await put(create ? "/api/save" : "/api/offer", save);
    if (create) await joined(await ppp.joinBrowser(signer));
  }
  const value: SaveContextValue = {
    loaded,
    chartKey,
    setChartKey,
    credential,
    log,
    storageReady,
    account,
    home,
    openSignIn,
    say,
    fail,
    signIn,
    signOut,
    publish,
  };
  return <SaveContext value={value}>{children}</SaveContext>;
}

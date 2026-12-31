import { useNavigate, useParams } from "@tanstack/react-router";
import { createContext, type RefObject, use, useEffect, useRef, useState } from "react";
import type { SaveDocumentV1 } from "./document";
import { getHome, HOME_PATH, type Home } from "./home";
import { useT } from "./i18n";
import { errorText } from "./i18n/errors";
import { restartLive, useLiveData } from "./live";
import { calculateRanking, songsOf } from "./metrics";
import { recordLines } from "./modules";
import { applyPalette } from "./palettes";
import type { Me, Signer } from "./phigrospp";
import { type Credential, clearCredentials, listCredentials, saveCredential } from "./store";
import { topics } from "./topics";

export type Records = Parameters<typeof calculateRanking>[0];

interface SaveContextValue {
  // the signed-in player's: their save's, or the bests phigros.tools has of them until it's uploaded
  records?: Records;
  // `songId:LEVEL` selected on Overview, its song tints the background on every page
  chartKey: string;
  setChartKey: (value: string) => void;
  credential?: Credential;
  log: string;
  storageReady: boolean;
  // from the page's cookie until storage is read, then from the key
  account?: string;
  // the account's
  home: Home | null;
  // set by <SignInDialog>
  openSignIn: RefObject<(() => void) | undefined>;
  say: (text: string) => void;
  fail: (error: unknown) => void;
  signIn: (how: { code: string } | { phrase: string }) => Promise<void>;
  signOut: () => Promise<void>;
  // puts a rebuilt save on the signed-in profile, whose game then offers it, or on a new profile made from `create`
  publish: (document: SaveDocumentV1, create?: { name: string; seed: Uint8Array }) => Promise<void>;
}

const SaveContext = createContext<SaveContextValue | undefined>(undefined);

export function useSave(): SaveContextValue {
  const value = use(SaveContext);
  if (!value) throw new Error("useSave() must be used within <SaveProvider>");
  return value;
}

// declared bests count for nothing, as in the profile's RKS
const recordsOf = ({ document, profile }: Home): Records =>
  document ?? { songs: songsOf(profile.top.filter((best) => best.status !== "declared")) };

const firstChart = (home: Home | null) =>
  (home && calculateRanking(recordsOf(home)).charts[0]?.key) ?? "";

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
  const [read, setHome] = useState(rendered);
  const [chartKey, setChartKey] = useState(() => firstChart(rendered));
  const { id: pageSong } = useParams({ strict: false });
  const accentSong = pageSong ?? chartKey.slice(0, chartKey.lastIndexOf(":"));
  const [credential, setCredential] = useState<Credential>();
  const [log, setLog] = useState("");
  const [storageReady, setStorageReady] = useState(false);
  const account = storageReady ? credential?.playerId : read?.id;
  const home = read?.id === account ? read : null;
  const openSignIn = useRef<() => void>(undefined);
  const say = (text: string) => setLog(text);
  const fail = (error: unknown) => say(`✗ ${errorText(error)}`);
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
      .catch((error) => say(`✗ ${t.save.storageUnavailable(errorText(error))}`))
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
  const pushed = useLiveData(
    account ? { path: HOME_PATH, topics: [topics.player(account)] } : undefined,
    undefined as Home | undefined,
  );
  useEffect(() => {
    // the socket reads the cookie it opened with, the other account until restartLive
    if (pushed && pushed.id === account) setHome(pushed);
  }, [pushed, account]);
  // the cookie the signed-in player's pages render with (server/session.ts)
  async function startSession(signedIn: Credential) {
    const ppp = await import("./phigrospp");
    await ppp.request(signedIn.signer!, "POST", "/api/session");
    restartLive();
    const next = await getHome();
    setHome(next);
    setChartKey(firstChart(next));
  }
  // the server forgets this browser's keys too, they're only kept here otherwise
  async function forget(credentials: Credential[]) {
    const ppp = await import("./phigrospp");
    for (const { signer } of credentials)
      if (signer)
        await ppp
          .call(signer, "DELETE", "/api/devices", signer.public.toHex())
          .catch(() => undefined);
  }
  async function joined({ signer, me }: { signer: Signer; me: Me }) {
    const before = await listCredentials();
    const signedIn = { playerId: me.id, signer };
    await saveCredential(signedIn);
    setCredential(signedIn);
    await startSession(signedIn);
    await forget(before);
  }
  async function signIn(how: { code: string } | { phrase: string }) {
    const ppp = await import("./phigrospp");
    await joined(
      "code" in how ? await ppp.redeem(how.code) : await ppp.signInWithPhrase(how.phrase),
    );
  }
  async function signOut() {
    await forget(await listCredentials());
    await fetch("/api/session", { method: "DELETE" });
    restartLive();
    await clearCredentials();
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
    records: home ? recordsOf(home) : undefined,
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

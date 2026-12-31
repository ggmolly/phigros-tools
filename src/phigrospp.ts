import { UAParser } from "ua-parser-js";
import { AppError } from "./i18n/errors";
import { concat, rawSigner, type Signer, signedRequest } from "./signing";

export { pack } from "./signing";

import WORDS from "./words.txt?raw";

// the browser signs in with its own Ed25519 key, added with a code a signed-in device shows
// the recovery phrase is the profile's own key: it's only used to make such a code, then dropped

export interface Device {
  key: string;
  // the device's model or browser until the player renames it
  name: string;
  added: number;
  seen: number;
  you: boolean;
}

export interface Me {
  id: string;
  name: string;
  number: number;
  avatar: string;
  save: number | null;
  offer: number | null;
}

export type { Signer };

const PHRASE = 16;
const words = WORDS.split("\n").filter(Boolean);

// the stamp only goes forward per key, like the game's (see server/auth.ts)
let stamp = 0;

export async function call(
  signer: Signer,
  method: string,
  path: string,
  body: Uint8Array | string = "",
): Promise<Response> {
  const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body;
  for (let again = false; ; again = true) {
    stamp = Math.max(Date.now(), stamp + 1);
    const response = await fetch(path, {
      method,
      body: await signedRequest(signer, method, path, bytes, stamp),
    });
    if (response.status !== 409 || again) return response;
    // a 409 without the last stamp is the server's answer, not a stamp to catch up with
    const { last } = await response.clone().json();
    if (!last) return response;
    stamp = Math.max(stamp, last);
  }
}

async function answer<T>(response: Response): Promise<T> {
  if (response.ok) return response.json();
  const { code } = await response.json().catch(() => ({}));
  if (code === "removed") throw new AppError("pppRemoved");
  if (code === "no-code") throw new AppError("pppNoCode");
  if (code === "no-name") throw new AppError("pppNoName");
  if (code === "name-full") throw new AppError("pppNameFull");
  // why a friend was refused (server/friends.ts)
  const friend = {
    unknown: "friendUnknown",
    self: "friendSelf",
    full: "friendFull",
    slow: "friendSlow",
  } as const;
  if (code in friend) throw new AppError(friend[code as keyof typeof friend]);
  if (response.status === 403 || response.status === 404) throw new AppError("pppNoProfile");
  throw new AppError("pppServer", String(response.status));
}

export const request = async <T>(
  signer: Signer,
  method: string,
  path: string,
  body?: Uint8Array | string,
) => answer<T>(await call(signer, method, path, body));

// no script can read the key, except in a browser whose crypto.subtle has no Ed25519
async function newSigner(): Promise<Signer> {
  const pair = await crypto.subtle
    .generateKey("Ed25519", false, ["sign", "verify"])
    .catch(() => undefined);
  if (!pair) return rawSigner(crypto.getRandomValues(new Uint8Array(32)));
  const { privateKey, publicKey } = pair as CryptoKeyPair;
  return {
    key: privateKey,
    public: new Uint8Array(await crypto.subtle.exportKey("raw", publicKey)),
  };
}

export function newPhrase() {
  const seed = crypto.getRandomValues(new Uint8Array(PHRASE));
  return { seed, words: Array.from(seed, (byte) => words[byte]!) };
}

// words are read by their first 4 letters, like the game does
function phraseSeed(phrase: string): Uint8Array {
  const typed = phrase.toLowerCase().match(/[a-z]+/g) ?? [];
  const bytes = typed.map((word) => {
    const byte = words.findIndex((w) => w.slice(0, 4) === word.slice(0, 4));
    if (byte < 0) throw new AppError("pppWord", word);
    return byte;
  });
  if (bytes.length !== PHRASE) throw new AppError("pppWords", String(bytes.length));
  return new Uint8Array(bytes);
}

export async function seedSigner(seed: Uint8Array): Promise<Signer> {
  const hashed = await crypto.subtle.digest(
    "SHA-512",
    concat([new TextEncoder().encode("phigros++ identity"), seed]),
  );
  return rawSigner(new Uint8Array(hashed, 0, 32));
}

function deviceName(): string {
  const { browser, os } = UAParser(navigator.userAgent);
  return [browser.name, os.name].filter(Boolean).join(" on ") || "Browser";
}

export async function redeem(code: string): Promise<{ signer: Signer; me: Me }> {
  const signer = await newSigner();
  await request(signer, "PUT", "/api/devices", JSON.stringify({ code, name: deviceName() }));
  return { signer, me: await request<Me>(signer, "POST", "/api/me") };
}

// the profile's own key only makes a code, which a new browser key redeems
export async function joinBrowser(owner: Signer) {
  const { code } = await request<{ code: string }>(owner, "POST", "/api/invite");
  return redeem(code);
}

export const signInWithPhrase = async (phrase: string) =>
  joinBrowser(await seedSigner(phraseSeed(phrase)));

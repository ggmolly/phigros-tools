/*
 * Ed25519 through WebCrypto, for what signs outside of the game: a browser signed in to a profile (src/phigrospp.ts),
 * and the site and its Discord bot to each other (server/bot.ts, bot/site.ts).
 */

export interface Signer {
  key: CryptoKey;
  public: Uint8Array;
}

// the key also signs replays, so a request's signature is of its own kind
const REQUEST = "phigros.tools request v1\0";
const SIGNATURE = 64;
const text = (value: string) => new TextEncoder().encode(value);

export const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

/** The key of its PKCS#8 bytes, as `bun bot/keys.ts` makes them. */
export async function secretKey(pkcs8: Uint8Array): Promise<Signer> {
  const key = await crypto.subtle.importKey("pkcs8", pkcs8 as BufferSource, "Ed25519", true, [
    "sign",
  ]);
  const { x } = await crypto.subtle.exportKey("jwk", key);
  return { key, public: Uint8Array.fromBase64(x!, { alphabet: "base64url" }) };
}

const sign = async (signer: Signer, bytes: Uint8Array) =>
  new Uint8Array(await crypto.subtle.sign("Ed25519", signer.key, bytes as BufferSource));

/**
 * A request's body signed like Phigros++ signs them (`signed` in server/auth.ts): the public key, the signature, the
 * time (`stamp`, which only goes forward per key), then the body.
 */
export async function signedRequest(
  signer: Signer,
  method: string,
  path: string,
  body: Uint8Array,
  stamp: number,
) {
  const message = new Uint8Array(8 + body.length);
  new DataView(message.buffer).setBigInt64(0, BigInt(stamp), true);
  message.set(body, 8);
  const signature = await sign(signer, concat([text(`${REQUEST}${method} ${path}\n`), message]));
  return concat([signer.public, signature, message]);
}

/** `bytes` behind their signature, which is good for this `domain` only. */
export const seal = async (signer: Signer, domain: string, bytes: Uint8Array) =>
  concat([await sign(signer, concat([text(domain), bytes])), bytes]);

/** What `seal` signed with the raw public `key`, undefined when it didn't. */
export async function unseal(key: Uint8Array, domain: string, sealed: Uint8Array) {
  const bytes = sealed.subarray(SIGNATURE);
  const from = await crypto.subtle.importKey("raw", key as BufferSource, "Ed25519", false, [
    "verify",
  ]);
  const good = await crypto.subtle.verify(
    "Ed25519",
    from,
    sealed.subarray(0, SIGNATURE) as BufferSource,
    concat([text(domain), bytes]),
  );
  return good ? bytes : undefined;
}

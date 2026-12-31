export interface Signer {
  // the secret's own 32 bytes where crypto.subtle has no Ed25519: noble signs then, imported once needed as in
  // release.ts
  key: CryptoKey | Uint8Array;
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

// files one after the other: a 1 byte name length, the name, a 4 byte LE length and the file
export function unpack(body: Uint8Array): Record<string, Uint8Array> {
  const view = new DataView(body.buffer, body.byteOffset, body.byteLength);
  const files: Record<string, Uint8Array> = {};
  for (let at = 0; at < body.length; ) {
    const head = at + 1 + body[at]!;
    if (head + 4 > body.length) throw new Error("Not a save");
    const name = new TextDecoder().decode(body.subarray(at + 1, head));
    const size = view.getUint32(head, true);
    if (head + 4 + size > body.length) throw new Error("Not a save");
    files[name] = body.subarray(head + 4, head + 4 + size);
    at = head + 4 + size;
  }
  return files;
}

export function pack(files: Record<string, Uint8Array>) {
  return concat(
    Object.entries(files).flatMap(([name, data]) => {
      const head = new Uint8Array(1 + name.length + 4);
      head[0] = name.length;
      head.set(text(name), 1);
      new DataView(head.buffer).setUint32(1 + name.length, data.length, true);
      return [head, data];
    }),
  );
}

export async function secretKey(pkcs8: Uint8Array): Promise<Signer> {
  const key = await crypto.subtle.importKey("pkcs8", pkcs8 as BufferSource, "Ed25519", true, [
    "sign",
  ]);
  const { x } = await crypto.subtle.exportKey("jwk", key);
  return { key, public: Uint8Array.fromBase64(x!, { alphabet: "base64url" }) };
}

export const rawSigner = async (key: Uint8Array): Promise<Signer> => ({
  key,
  public: await (await import("@noble/ed25519")).getPublicKeyAsync(key),
});

export const sign = async ({ key }: Signer, bytes: Uint8Array) =>
  key instanceof Uint8Array
    ? (await import("@noble/ed25519")).signAsync(bytes, key)
    : new Uint8Array(await crypto.subtle.sign("Ed25519", key, bytes as BufferSource));

// signed like Phigros++ does (`signed` in server/auth.ts): public key, signature, time (only goes forward per key)
// and body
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

export const seal = async (signer: Signer, domain: string, bytes: Uint8Array) =>
  concat([await sign(signer, concat([text(domain), bytes])), bytes]);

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

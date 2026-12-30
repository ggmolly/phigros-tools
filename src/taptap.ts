import { createServerFn } from "@tanstack/react-start";
import * as v from "valibot";
import type { SaveDocumentV1 } from "./document";
import { AppError } from "./i18n/errors";
import { openArchive, parseArchive } from "./save";

// logs in to TapTap as the game does without a browser (the OAuth device flow), then reads the player's newest save.
// only China's cloud is left: the global one closed in november 2026

const CLIENT = "rAK3FfdieFob2Nn8Am";
const KEY = "Qr9AEqtuoSVS3zeD6iVbM4ZC0AtkJcQ89tywVyi0";
const LOGIN = "https://accounts.tapapis.cn/oauth2/v1";
const PROFILE = `https://open.tapapis.cn/account/profile/v1?client_id=${CLIENT}`;
const CLOUD = "https://rak3ffdi.cloud.tds1.tapapis.cn/1.1";
const NO_USER = 211;

const codeAnswer = v.object({
  data: v.object({
    device_code: v.string(),
    user_code: v.string(),
    qrcode_url: v.pipe(v.string(), v.startsWith("https://")),
    expires_in: v.number(),
    interval: v.number(),
  }),
});
const macToken = v.object({
  kid: v.string(),
  access_token: v.string(),
  token_type: v.string(),
  mac_key: v.string(),
  mac_algorithm: v.literal("hmac-sha-1"),
});
const tokenAnswer = v.object({ data: v.union([macToken, v.object({ error: v.string() })]) });
const profileAnswer = v.object({
  data: v.object({
    openid: v.string(),
    unionid: v.optional(v.string(), ""),
    name: v.optional(v.string(), ""),
    avatar: v.optional(v.string(), ""),
  }),
});
const userAnswer = v.union([
  v.object({ sessionToken: v.string(), objectId: v.string() }),
  v.object({ code: v.number() }),
]);
const savesAnswer = v.object({
  results: v.array(
    v.object({
      summary: v.string(),
      updatedAt: v.string(),
      modifiedAt: v.object({ iso: v.string() }),
      gameFile: v.object({ url: v.string() }),
    }),
  ),
});

async function ask<S extends v.GenericSchema>(schema: S, url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const answer = v.safeParse(schema, await response.json().catch(() => undefined));
  if (!answer.success) throw new AppError("taptapFailed", `HTTP ${response.status}`);
  return answer.output;
}

// a form body without headers is a request browsers send to another site without asking it first
const post = <S extends v.GenericSchema>(
  schema: S,
  path: string,
  device: string,
  fields: Record<string, string>,
  signal: AbortSignal,
) =>
  ask(schema, `${LOGIN}${path}`, {
    method: "POST",
    signal,
    body: new URLSearchParams({
      client_id: CLIENT,
      platform: "unity",
      info: JSON.stringify({ device_id: device }),
      ...fields,
    }),
  });

export interface LoginCode {
  device: string;
  code: string;
  shown: string;
  url: string;
  interval: number;
  expires: number;
}

export async function loginCode(signal: AbortSignal): Promise<LoginCode> {
  const device = crypto.randomUUID();
  const fields = { response_type: "device_code", scope: "public_profile", version: "2.1" };
  const { data } = await post(codeAnswer, "/device/code", device, fields, signal);
  return {
    device,
    code: data.device_code,
    shown: data.user_code,
    url: data.qrcode_url,
    interval: Math.max(data.interval, 1) * 1000,
    expires: Date.now() + data.expires_in * 1000,
  };
}

export type LoginStatus = "waiting" | "scanned" | "approved";

async function approval(
  { device, code, interval, expires }: LoginCode,
  onStatus: (status: LoginStatus) => void,
  signal: AbortSignal,
) {
  const fields = {
    grant_type: "device_token",
    secret_type: "hmac-sha-1",
    code,
    version: "1.0",
  };
  while (Date.now() < expires) {
    await new Promise((resolve) => setTimeout(resolve, interval));
    signal.throwIfAborted();
    const answer = await post(tokenAnswer, "/token", device, fields, signal).catch((error) => {
      // a phone cuts requests while TapTap is in front of the browser: the next one tells
      if (error instanceof AppError) throw error;
    });
    if (!answer) continue;
    if ("kid" in answer.data) return answer.data;
    const { error } = answer.data;
    if (error === "authorization_waiting") onStatus("scanned");
    else if (error === "access_denied") throw new AppError("taptapDeclined");
    else if (error === "invalid_grant_code") break;
    else if (error !== "authorization_pending") throw new AppError("taptapFailed", error);
  }
  throw new AppError("taptapExpired");
}

// TapTap's MAC signature of one GET
async function sign(token: v.InferOutput<typeof macToken>, url: string) {
  const { host, pathname, search } = new URL(url);
  const ts = Math.floor(Date.now() / 1000);
  const nonce = crypto.getRandomValues(new Uint32Array(1))[0]!;
  const encoder = new TextEncoder();
  const hmac = { name: "HMAC", hash: "SHA-1" };
  const key = await crypto.subtle.importKey("raw", encoder.encode(token.mac_key), hmac, false, [
    "sign",
  ]);
  const text = `${ts}\n${nonce}\nGET\n${pathname}${search}\n${host}\n443\n\n`;
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(text)));
  return `MAC id="${token.kid}",ts="${ts}",nonce="${nonce}",mac="${mac.toBase64()}"`;
}

const SIGNED =
  /^MAC id="[^"\\]{1,4096}",ts="\d{1,12}",nonce="\d{1,12}",mac="[A-Za-z0-9+/=]{1,64}"$/;

// the one request TapTap refuses from a browser. the server sees its signature, good once, and the profile, never the
// token, and keeps neither
const taptapProfile = createServerFn({ method: "POST" })
  .validator((signature: unknown) => v.parse(v.pipe(v.string(), v.regex(SIGNED)), signature))
  .handler(({ data }) =>
    ask(profileAnswer, PROFILE, { headers: { Authorization: data } }).catch(() => null),
  );

export async function taptapSave(
  code: LoginCode,
  onStatus: (status: LoginStatus) => void,
  signal: AbortSignal,
): Promise<SaveDocumentV1> {
  const token = await approval(code, onStatus, signal);
  onStatus("approved");
  const signature = await sign(token, PROFILE);
  // a refused signature is quoted in the error, which players would post in their screenshots
  const profile = await taptapProfile({ data: signature, signal }).catch(() => null);
  if (!profile) throw new AppError("taptapFailed", "profile");
  const app = { "X-LC-Id": CLIENT, "X-LC-Key": KEY };
  // failOnNotExist: an account that never played gets an error, not an empty Phigros account
  const user = await ask(userAnswer, `${CLOUD}/users?failOnNotExist=true`, {
    method: "POST",
    signal,
    headers: { ...app, "Content-Type": "application/json" },
    body: JSON.stringify({ authData: { taptap: { ...token, ...profile.data } } }),
  });
  if ("code" in user)
    throw user.code === NO_USER
      ? new AppError("taptapNoSave")
      : new AppError("taptapFailed", String(user.code));
  const owner = { __type: "Pointer", className: "_User", objectId: user.objectId };
  const query = new URLSearchParams({ limit: "100", where: JSON.stringify({ user: owner }) });
  const { results } = await ask(savesAnswer, `${CLOUD}/gamesaves?${query}`, {
    signal,
    headers: { ...app, "X-LC-Session": user.sessionToken },
  });
  const [newest] = results.sort((a, b) => (a.modifiedAt.iso < b.modifiedAt.iso ? 1 : -1));
  if (!newest) throw new AppError("taptapNoSave");
  const file = await fetch(newest.gameFile.url, { signal });
  if (!file.ok) throw new AppError("taptapFailed", `HTTP ${file.status}`);
  const archive = await openArchive(new Uint8Array(await file.arrayBuffer()));
  return parseArchive(archive, { cloudUpdatedAt: newest.updatedAt, summary: newest.summary });
}

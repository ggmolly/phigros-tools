import { ANSWERED, type Asked, TOLD, type Told } from "../src/bot";
import { secretKey, signedRequest, unseal } from "../src/signing";
import { config } from "./config";

const signer = await secretKey(Uint8Array.fromHex(config.BOT_SECRET));
const site = Uint8Array.fromHex(config.SITE_KEY);
const json = (bytes: Uint8Array) => JSON.parse(new TextDecoder().decode(bytes));

// one at a time: the site refuses a request whose time isn't after the last one's
let asking: Promise<unknown> = Promise.resolve();
let stamp = 0;

/** Asks the site by name (server/bot.ts), and only takes an answer the site sealed for this very request. */
export function ask<W extends keyof Asked>(what: W, query: Asked[W][0] = {}) {
  const answer = asking.then(async (): Promise<Asked[W][1]> => {
    const path = `/api/bot/${what}`;
    const nonce = crypto.randomUUID();
    const body = new TextEncoder().encode(JSON.stringify({ ...query, nonce }));
    stamp = Math.max(Date.now(), stamp + 1);
    const response = await fetch(config.SITE_URL + path, {
      method: "POST",
      body: await signedRequest(signer, "POST", path, body, stamp),
    });
    if (!response.ok) throw new Error(`${what}: HTTP ${response.status}`);
    const sealed = await unseal(site, ANSWERED, await response.bytes());
    const answered = sealed && json(sealed);
    if (answered?.nonce !== nonce) throw new Error(`${what}: not the site's answer`);
    return answered.answer;
  });
  asking = answer.catch(() => undefined);
  return answer;
}

/** An image of the site's to send with a message, asked from the app: Discord then needs to reach nothing. */
export async function file(path: string, name: string) {
  const image = await fetch(config.SITE_URL + path);
  if (!image.ok) throw new Error(`${path}: HTTP ${image.status}`);
  return { attachment: Buffer.from(await image.arrayBuffer()), name };
}

const last = new Map<string, number>();

/**
 * What the site told through the broker (server/queue.ts), undefined when the site didn't seal it or when it isn't
 * newer than the last of its kind from the same sender: one sent again is refused.
 */
export async function heard(content: Uint8Array): Promise<Told | undefined> {
  const sealed = await unseal(site, TOLD, content);
  if (!sealed) return undefined;
  const told: Told = json(sealed);
  // counts and posts come through queues of their own, each in its order
  const line = `${told.from} ${told.t === "count"}`;
  if (told.time <= (last.get(line) ?? 0)) return undefined;
  last.set(line, told.time);
  return told;
}

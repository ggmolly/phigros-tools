import { RedisClient } from "bun";
import { log } from "./log";

// what a process leaves the next one as it stops for a deploy (deploy.sh), kept a minute in Dragonfly and never on
// disk. nothing is handed over without DRAGONFLY_URL
const url = process.env.DRAGONFLY_URL;
const kv = url ? new RedisClient(url) : undefined;
const KEEP = 60;

export async function handOver(name: string, value: unknown) {
  if (!kv) return;
  const text = JSON.stringify(value);
  await kv
    .set(`handover:${name}`, text, "EX", KEEP)
    .then(() => log.info("handover", { name, bytes: text.length }))
    .catch((error) => log.error("handover.failed", { name, error }));
}

export async function takeOver<T>(name: string): Promise<T | undefined> {
  if (!kv) return undefined;
  const text: string | null = await kv.send("GETDEL", [`handover:${name}`]).catch((error) => {
    log.error("takeover.failed", { name, error });
    return null;
  });
  if (!text) return undefined;
  log.info("takeover", { name, bytes: text.length });
  return JSON.parse(text);
}

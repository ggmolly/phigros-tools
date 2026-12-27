import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { HTTPError } from "nitro/h3";
import { db } from "./db";
import { clean, player, playerId } from "./players";
import { mcp_tokens } from "./schema";

// a token lets an admin's agent use /api/mcp and nothing else (server/mcp.ts). it's told once, when made
const hashOf = (token: string) => createHash("sha256").update(token).digest();

export async function mint(text: string, who: { key: Uint8Array }) {
  const name = clean(text);
  if (!name) throw HTTPError.status(400);
  const token = `pmcp_${randomBytes(32).toString("base64url")}`;
  await db
    .insert(mcp_tokens)
    .values({ hash: hashOf(token), owner: who.key, name, created: Date.now() });
  return { token };
}

export const tokens = async () =>
  (await db.select().from(mcp_tokens).orderBy(mcp_tokens.created)).map(
    ({ hash, owner, ...token }) => ({
      ...token,
      id: Buffer.from(hash).toString("hex"),
      player: playerId(owner),
    }),
  );

export async function revoke(id: string) {
  const gone = await db
    .delete(mcp_tokens)
    .where(eq(mcp_tokens.hash, Buffer.from(id, "hex")))
    .returning();
  if (!gone.length) throw HTTPError.status(404);
}

// who a request's token names, while they're an admin
export async function bearer(request: Request) {
  const token = /^Bearer (pmcp_[\w-]{43})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return undefined;
  const [found] = await db
    .update(mcp_tokens)
    .set({ used: Date.now() })
    .where(eq(mcp_tokens.hash, hashOf(token)))
    .returning({ owner: mcp_tokens.owner, name: mcp_tokens.name });
  const who = found && (await player(found.owner));
  return who?.roles?.includes("admin") ? { id: who.id, name: found!.name } : undefined;
}

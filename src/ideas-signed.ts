import { request, type Signer } from "./phigrospp";
import type { Kind } from "./roadmap";

// what a signed-in profile does on the roadmap (server/roadmap.ts), loaded when it does
// the ideas the profile upvoted
export const listVotes = (signer: Signer) => request<string[]>(signer, "POST", "/api/ideas/votes");

export const voteIdea = (signer: Signer, id: string, on: boolean) =>
  request<string[]>(signer, "PUT", "/api/ideas/votes", `${on ? "+" : "-"}${id}`);

// `id` is null when the bot hasn't opened the thread yet
export const postIdea = (signer: Signer, idea: { kind: Kind; title: string; body: string }) =>
  request<{ id: string | null }>(signer, "POST", "/api/ideas", JSON.stringify(idea));

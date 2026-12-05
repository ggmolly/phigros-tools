import { createHmac } from "node:crypto";
import type { Peer } from "crossws";
import { isbot } from "isbot";
import { config } from "./config";

// what a request tells of who sent it, without keeping who: the pages seen, the log and the errors pages report all
// read it here

// Unity names itself, and the game's sockets come from no page
export function clientOf(request: Request) {
  const { headers } = request;
  const agent = headers.get("user-agent") ?? "";
  const socket = headers.get("upgrade") === "websocket" && !headers.has("origin");
  if (headers.has("x-unity-version") || agent.startsWith("UnityPlayer/") || socket) return "game";
  return !agent || isbot(agent) ? "bot" : "browser";
}

export function countryOf(request: Request) {
  const country = request.headers.get("cf-ipcountry") ?? "";
  return /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null;
}

export const addressOf = (request: Request) => request.headers.get("cf-connecting-ip") ?? "";
export const peerAddress = (peer: Peer) => addressOf(peer.request) || peer.remoteAddress || "";

// changes every day, and neither the address nor the user agent is kept
export function visitorOf(request: Request, day: string) {
  return createHmac("sha256", config.hash_secret)
    .update(`${day}:${addressOf(request)}:${request.headers.get("user-agent") ?? ""}`)
    .digest("hex")
    .slice(0, 16);
}

import type { Peer } from "crossws";
import { defineWebSocketHandler } from "nitro/h3";
import * as v from "valibot";
import { addressOf } from "../../client";
import { consume, follow, leave } from "../../live";

const Topics = v.pipe(v.array(v.pipe(v.string(), v.maxLength(256))), v.maxLength(32));
// pages open at once from one address, a few tabs on each device behind it
const MAX_OPEN = 32;
const open = new Map<string, number>();
const addressOfPeer = (peer: Peer) => addressOf(peer.request) || peer.remoteAddress || "";

// a page's live events: it sends the topics it follows as they change (src/topics.ts), and gets { topic, event, data }
export default defineWebSocketHandler({
  open(peer) {
    const address = addressOfPeer(peer);
    const count = (open.get(address) ?? 0) + 1;
    open.set(address, count);
    if (count > MAX_OPEN) return peer.close(1008, "Too many pages open");
    consume();
  },
  message(peer, message) {
    try {
      follow(peer, v.parse(Topics, message.json()));
    } catch {
      peer.close(1003, "Not a list of topics");
    }
  },
  close(peer) {
    const address = addressOfPeer(peer);
    const count = open.get(address)! - 1;
    if (count) open.set(address, count);
    else open.delete(address);
    leave(peer);
  },
});

import { defineWebSocketHandler } from "nitro/h3";
import * as v from "valibot";
import { peerAddress } from "../../client";
import { consume, follow, LIVE_PATH, leave } from "../../live";

const Topic = v.pipe(v.string(), v.maxLength(256));
const Follows = v.pipe(
  v.array(
    v.union([
      Topic,
      v.object({
        path: v.pipe(v.string(), v.maxLength(512), v.regex(LIVE_PATH)),
        topics: v.pipe(v.array(Topic), v.maxLength(32)),
      }),
    ]),
  ),
  v.maxLength(32),
);
// pages open at once from one address, a few tabs on each device behind it
const MAX_OPEN = 32;
const open = new Map<string, number>();

// a page's live events: it sends the topics and API paths it follows as they change (src/live.ts), and gets
// { topic, event, data } for a topic, { path, data } for a path
export default defineWebSocketHandler({
  open(peer) {
    const address = peerAddress(peer);
    const count = (open.get(address) ?? 0) + 1;
    open.set(address, count);
    if (count > MAX_OPEN) return peer.close(1008, "Too many pages open");
    consume();
  },
  message(peer, message) {
    try {
      follow(peer, v.parse(Follows, message.json()));
    } catch {
      peer.close(1003, "Not a list of topics and paths");
    }
  },
  close(peer) {
    const address = peerAddress(peer);
    const count = open.get(address)! - 1;
    if (count) open.set(address, count);
    else open.delete(address);
    leave(peer);
  },
});

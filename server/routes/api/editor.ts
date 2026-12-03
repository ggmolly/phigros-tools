import { defineWebSocketHandler } from "nitro/h3";
import { closed, message, open } from "../../editor";

// the socket the chart editor's windows and Phigros++ pair and sync through (server/editor.ts)
export default defineWebSocketHandler({
  open,
  message: (peer, sent) =>
    message(peer, typeof sent.rawData === "string" ? sent.rawData : sent.uint8Array()),
  close: closed,
});

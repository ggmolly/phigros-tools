import { defineHandler } from "nitro/h3";
import { topics } from "../../../src/topics";
import { signedPlayer } from "../../auth";
import { announce } from "../../queue";
import { importRecords } from "../../records";

// a registered player's records as their game has them, marked imported, answered with the bests the game lacks
export default defineHandler(async (event) => {
  const { key, body, found } = await signedPlayer(event);
  const { count, raised, moved, better, typed } = await importRecords(
    key,
    new TextDecoder().decode(body),
  );
  await Promise.all([
    announce(topics.player(found.id)),
    ...raised.map(({ song, level }) => announce(topics.chart(song, level))),
    moved && announce(topics.ranking),
  ]);
  return { count, better, typed };
});

import { createHash } from "node:crypto";
import { defineHandler, HTTPError } from "nitro/h3";
import { gameSongId, isLevel } from "../../../src/catalog";
import { REPLAY_SIGNED, replayDomain, replayHeader, validMods } from "../../../src/coo";
import { topics } from "../../../src/topics";
import { signedSync, verifySignature } from "../../auth";
import { addFanReplay, fanBusy, fanPlayedBy, fanTitle, isFan } from "../../fancharts";
import { note } from "../../log";
import { announce, queueVerify } from "../../queue";
import { addReplay, playedBy, REPLAY_DIR } from "../../replays";

// a verified replay replaces an imported record of the same score. sending it again changes nothing,
// and a play another player sent first is theirs. a fan chart's replay only counts on its own leaderboard
// (server/fancharts.ts), without modifiers
export default defineHandler(async (event) => {
  const { key, device, body, found } = await signedSync(event);
  const data = body.subarray(0, -REPLAY_SIGNED);
  const signer = body.subarray(-REPLAY_SIGNED, -64);
  let header: ReturnType<typeof replayHeader>;
  try {
    header = replayHeader(data);
  } catch (error) {
    throw HTTPError.status(400, (error as Error).message);
  }
  const message = Buffer.concat([Buffer.from(replayDomain(header.version)), data]);
  if (!Buffer.from(signer).equals(device) || !verifySignature(device, message, body.subarray(-64)))
    throw HTTPError.status(400, "Not signed by this key");
  const fan = header.site !== "";
  // the game never sends a challenge mode play, whose score leaves the combo out
  if (!validMods(header.mods, header.challenge) || header.challenge)
    throw HTTPError.status(400, "Bad modifiers");
  // PostgreSQL keeps no NUL in a text, and no replay of the game has one. the game always names its device and
  // system: a replay without them is a public one (GET /api/replays/:id) signed again. PostgreSQL ranks NaN first
  if (
    JSON.stringify(header).includes("\\u0000") ||
    !header.device ||
    !header.os ||
    !Number.isFinite(header.accuracy)
  )
    throw HTTPError.status(400, "Not a replay");
  const song = gameSongId(header.id);
  // the worker opens the chart by both: a ranked level, and a song that names a folder (maybe of a game update the
  // site doesn't have yet)
  if (fan ? !isFan(header) : !isLevel(header.difficulty) || /[/\\]|^\.{0,2}$/.test(song))
    throw HTTPError.status(400, "Not a ranked chart");
  // the game sends the chart first (PUT /api/fancharts/<sha512>), then the replay again
  if (header.site === "file" && (await fanTitle(header.hash)) === undefined)
    throw HTTPError.status(424, "Chart not sent");
  const play = createHash("sha256").update(data).digest("hex");
  const first = await (fan ? fanPlayedBy(play) : playedBy(play));
  if (first && !Buffer.from(first.key).equals(key))
    throw HTTPError.status(409, "Sent by another player");
  if (first) return { id: first.sha256 };
  // the game sends it again later
  if (fan && (await fanBusy(key))) throw HTTPError.status(503, "Too many new fan charts wait");
  const sha256 = createHash("sha256").update(body).digest("hex");
  await Bun.write(`${REPLAY_DIR}/${sha256}.pigeon`, body);
  // the versions a player's problem happened on, in the request's log line
  note(event, { phigrospp: header.phigrospp, game: header.game });
  if (fan) {
    await addFanReplay(sha256, play, key, header);
    await queueVerify(`fan:${sha256}`);
    return { id: sha256 };
  }
  await addReplay(sha256, play, key, song, header);
  await queueVerify(sha256);
  await announce(topics.player(found.id));
  return { id: sha256 };
});

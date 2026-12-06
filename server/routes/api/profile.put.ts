import { defineHandler } from "nitro/h3";
import * as v from "valibot";
import { tagOf } from "../../../src/plays";
import { topics } from "../../../src/topics";
import { signed, signedJson } from "../../auth";
import { log } from "../../log";
import { player, setLook, setName } from "../../players";
import { announce } from "../../queue";
import { post } from "../../tell";

// the game leaves out what the player didn't fill in
const Profile = v.object({
  name: v.string(),
  intro: v.optional(v.string(), ""),
  avatar: v.optional(v.string(), ""),
  background: v.optional(v.string(), ""),
  unlisted: v.optional(v.boolean(), false),
});

// registers the signing key under its Phigros name, or follows a rename, and keeps what its profile shows:
// { name, intro, avatar, background, unlisted } in, { id, name, number, avatar } out. a refused name changes nothing
export default defineHandler(async (event) => {
  const { key, body } = await signed(event);
  const { name, ...look } = signedJson(Profile, body);
  const before = await player(key);
  const named = await setName(key, name);
  const moved = await setLook(key, look);
  // the name, avatar and listing show on the rankings
  const renamed = before?.name !== named.name || before.number !== named.number;
  // a broker down only loses the post, not the registration
  if (!before && !look.unlisted)
    void post({ t: "player", id: named.id, player: tagOf(named), date: Date.now() }).catch(
      (error) => log.warn("discord.failed", { id: named.id, error }),
    );
  await Promise.all([
    announce(topics.player(named.id)),
    (renamed || moved) && announce(topics.ranking),
  ]);
  return player(key);
});

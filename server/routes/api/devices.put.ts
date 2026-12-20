import { defineHandler } from "nitro/h3";
import * as v from "valibot";
import { topics } from "../../../src/topics";
import { signed, signedJson } from "../../auth";
import { redeemInvite } from "../../devices";
import { keyOf } from "../../players";
import { keepDevice, noticeOf } from "../../punishments";
import { announce } from "../../queue";
import { text } from "../../socket";

const Join = v.object({ code: v.string(), name: v.string(), device: v.optional(text(64)) });

// a new key joins the profile of the code it typed: { code, name, device } in, the profile's player and the
// punishment to tell of (as /api/me) out
export default defineHandler(async (event) => {
  const { device, body } = await signed(event);
  const { code, name, device: reported } = signedJson(Join, body);
  const joined = await redeemInvite(device, code, name, reported);
  const key = (await keyOf(joined.id))!;
  await keepDevice(key, reported);
  await announce(topics.player(joined.id));
  return { ...joined, punishment: (await noticeOf(key)) ?? null };
});

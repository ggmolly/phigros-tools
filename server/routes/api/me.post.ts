import { defineHandler } from "nitro/h3";
import * as v from "valibot";
import { signed, signedJson } from "../../auth";
import { or404 } from "../../page";
import { player } from "../../players";
import { keepDevice, noticeOf, refuseDevice } from "../../punishments";
import { savedAt } from "../../saves";
import { text } from "../../socket";

// the game says which device it runs on, older games and the site send nothing
const Greeting = v.object({ device: v.optional(text(64)) });

// phrase says whether it signed with the profile's own key (a device has no recovery phrase)
// save and offer are when the uploaded save and the one sent from the site were stored (ms)
// punishment is what the game tells of the punishment running, null without one to tell
export default defineHandler(async (event) => {
  const { key, device, body } = await signed(event);
  const found = or404(await player(key));
  const reported = body.length ? signedJson(Greeting, body).device : undefined;
  await refuseDevice(key, reported);
  await keepDevice(key, reported);
  return {
    ...found,
    phrase: Buffer.from(key).equals(device),
    save: (await savedAt(found.id, "saves")) ?? null,
    offer: (await savedAt(found.id, "offers")) ?? null,
    punishment: (await noticeOf(key)) ?? null,
  };
});

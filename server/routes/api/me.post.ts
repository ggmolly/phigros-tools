import { defineHandler } from "nitro/h3";
import { signed } from "../../auth";
import { or404 } from "../../page";
import { player } from "../../players";
import { savedAt } from "../../saves";

// phrase says whether it signed with the profile's own key (a device has no recovery phrase)
// save and offer are when the uploaded save and the one sent from the site were stored (ms)
export default defineHandler(async (event) => {
  const { key, device } = await signed(event);
  const found = or404(await player(key));
  return {
    ...found,
    phrase: Buffer.from(key).equals(device),
    save: (await savedAt(found.id, "saves")) ?? null,
    offer: (await savedAt(found.id, "offers")) ?? null,
  };
});

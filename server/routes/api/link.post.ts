import { defineHandler } from "nitro/h3";
import { tagOf } from "../../../src/plays";
import { signedPlayer } from "../../auth";
import { codeOf, linkedTo } from "../../interactions/users";

// the Discord account linked to the signing profile, and who asks with the code typed (body), if any
export default defineHandler(async (event) => {
  const { key, body, found } = await signedPlayer(event);
  const typed = new TextDecoder().decode(body);
  return {
    profile: tagOf(found),
    linked: await linkedTo(key),
    asking: (typed && (await codeOf(typed))) || null,
  };
});

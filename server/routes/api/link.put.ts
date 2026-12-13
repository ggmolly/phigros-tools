import { defineHandler, HTTPError } from "nitro/h3";
import { signedPlayer } from "../../auth";
import { approve } from "../../interactions/users";

// links the Discord account that asked with the code (body) to the signing profile
export default defineHandler(async (event) => {
  const { key, body } = await signedPlayer(event);
  const done = await approve(key, new TextDecoder().decode(body));
  if (!done) throw new HTTPError({ status: 404, body: { code: "no-code" } });
  return { linked: done.name };
});

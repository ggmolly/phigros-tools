import { defineHandler } from "nitro/h3";
import { signed } from "../../auth";
import { read } from "../../punishments";

// the game showed the notice of the punishment whose id is the body, so it's not told again
export default defineHandler(async (event) => {
  const { key, body } = await signed(event);
  await read(key, Number.parseInt(new TextDecoder().decode(body), 10) || 0);
  return { ok: true };
});

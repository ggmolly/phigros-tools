import { defineHandler } from "nitro/h3";
import { signedPlayer } from "../../auth";
import { rankingOfProfile } from "../../interactions/data";
import { codeOf, linkedTo } from "../../interactions/users";
import { profilePage } from "../../profiles";

// the signing profile as /link shows it, its linked Discord account, and who asks with the code typed (body)
export default defineHandler(async (event) => {
  const { key, body, found } = await signedPlayer(event);
  const typed = new TextDecoder().decode(body);
  const profile = (await profilePage(found.id))!;
  return {
    player: found,
    rks: profile.rks,
    rank: profile.rank,
    // the art of the profile's background, else of its best chart
    song: profile.background || rankingOfProfile(profile).charts[0]?.songId || null,
    linked: await linkedTo(key),
    asking: (typed && (await codeOf(typed))) || null,
  };
});

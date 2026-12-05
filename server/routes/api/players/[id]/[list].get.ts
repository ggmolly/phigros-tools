import { defineHandler, getRouterParam } from "nitro/h3";
import { LIST_MORE } from "../../../../../src/plays";
import { listOffset, or404 } from "../../../../page";
import { profileList } from "../../../../profiles";

// more of a player's recent plays or activity: ?offset= is how many are already shown
export default defineHandler(async (event) =>
  or404(
    await profileList(
      getRouterParam(event, "id")!,
      getRouterParam(event, "list")!,
      listOffset(event),
      LIST_MORE,
    ),
  ),
);

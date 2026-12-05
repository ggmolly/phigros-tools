import { defineHandler } from "nitro/h3";
import { latestFirsts } from "../../profiles";
import { openRooms } from "../../rooms";

// the latest ranks 1 and how many rooms are open, for the signed-out home page
export default defineHandler(async () => ({
  firsts: await latestFirsts(),
  rooms: openRooms().length,
}));

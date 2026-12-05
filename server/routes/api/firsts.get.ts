import { defineHandler } from "nitro/h3";
import { latestFirsts } from "../../profiles";
import { openRooms } from "../../rooms";

export default defineHandler(async () => ({
  firsts: await latestFirsts(),
  rooms: openRooms().length,
}));

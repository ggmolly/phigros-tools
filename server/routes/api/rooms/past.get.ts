import { defineHandler, getQuery } from "nitro/h3";
import { playedRooms } from "../../../rooms";

// the rooms that played, the latest first: ?offset= is how many are already shown
export default defineHandler((event) =>
  playedRooms(Math.max(0, Math.floor(Number(getQuery(event).offset)) || 0)),
);

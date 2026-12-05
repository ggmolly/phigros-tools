import { defineHandler } from "nitro/h3";
import { playedRooms } from "../../../matches";
import { listOffset } from "../../../page";

// the rooms that played, the latest first: ?offset= is how many are already shown
export default defineHandler((event) => playedRooms(listOffset(event)));

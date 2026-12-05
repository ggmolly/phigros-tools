import { defineHandler } from "nitro/h3";
import { sendSave } from "../../saves";

// the save the signing key's player uploaded, for their game to load
export default defineHandler((event) => sendSave(event, "saves"));

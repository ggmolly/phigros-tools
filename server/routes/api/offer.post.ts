import { defineHandler } from "nitro/h3";
import { sendSave } from "../../saves";

export default defineHandler((event) => sendSave(event, "offers"));

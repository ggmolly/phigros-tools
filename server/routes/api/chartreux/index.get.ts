import { defineHandler } from "nitro/h3";
import { allRuns } from "../../../chartreux";

export default defineHandler(allRuns);

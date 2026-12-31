import { defineHandler, getRouterParam } from "nitro/h3";
import { or404 } from "../../../page";
import { tournamentView } from "../../../tournaments";

export default defineHandler(async (event) =>
  or404(await tournamentView(getRouterParam(event, "id")!.toUpperCase())),
);

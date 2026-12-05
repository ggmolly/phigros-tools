import { defineHandler, getRouterParam } from "nitro/h3";
import { or404 } from "../../../page";
import { roomPage } from "../../../rooms";

export default defineHandler(async (event) =>
  or404(await roomPage(getRouterParam(event, "id")!.toUpperCase())),
);

import { defineHandler, getRouterParam } from "nitro/h3";
import { or404 } from "../../../page";
import { notes } from "../../../releases";

export default defineHandler(async (event) =>
  or404((await notes()).find(({ slug }) => slug === getRouterParam(event, "slug"))),
);

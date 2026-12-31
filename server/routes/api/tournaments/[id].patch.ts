import { defineHandler, getRouterParam } from "nitro/h3";
import { change } from "../../../tournaments";

export default defineHandler((event) => change(event, getRouterParam(event, "id")!.toUpperCase()));

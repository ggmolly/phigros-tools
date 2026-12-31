import { defineHandler } from "nitro/h3";
import { create } from "../../../tournaments";

export default defineHandler(create);

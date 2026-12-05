import { defineHandler } from "nitro/h3";
import { list } from "../../favourites";

export default defineHandler(list);

import { defineHandler, getRouterParam } from "nitro/h3";
import type { Ban } from "../../../../src/punishments";
import { drawn } from "../../../cards/draw";
import { LIST_FOOTER, type ListInput, listInput, renderListCard } from "../../../cards/list";
import { bannedCard } from "../../../cards/player";
import { or404, pngResponse } from "../../../page";
import { profilePage } from "../../../profiles";

const bannedList = drawn("bannedList", async (input: ListInput, ban: Ban) =>
  bannedCard(await renderListCard(input), ban, LIST_FOOTER),
);

// a player's best charts as the bot's /b30 draws them, the image their page links to (<id>.png)
export default defineHandler(async (event) => {
  const id = /^([0-9a-f]+)\.png$/.exec(getRouterParam(event, "file")!)?.[1];
  const profile = or404(id && (await profilePage(id)));
  const { input } = listInput(profile, "b30", "portrait");
  const ban = profile.punishment;
  return pngResponse(await (ban ? bannedList(input, ban) : renderListCard(input)));
});

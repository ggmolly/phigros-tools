import { defineHandler, getRouterParam, HTTPError } from "nitro/h3";
import * as v from "valibot";
import { signedJson, signedPlayer } from "../../../auth";
import { addFile } from "../../../fancharts";

const Text = v.object({
  title: v.string(),
  composer: v.string(),
  charter: v.string(),
  level: v.string(),
  difficulty: v.number(),
});

// the chart of a `boards` chapter of Phigros++, by its file's sha512: a line of json saying what it is, then its
// .phc, which its replays are judged on and nobody is served
export default defineHandler(async (event) => {
  const { body } = await signedPlayer(event);
  const at = body.indexOf(10);
  if (at < 0) throw HTTPError.status(400, "No chart");
  await addFile(
    getRouterParam(event, "id")!,
    signedJson(Text, body.subarray(0, at)),
    body.subarray(at + 1),
  );
  return { ok: true };
});

import { and, desc, eq } from "drizzle-orm";
import { defineHandler } from "nitro/h3";
import * as v from "valibot";
import { gameSongId } from "../../../../src/catalog";
import { signedJson, signedPlayer } from "../../../auth";
import { db } from "../../../db";
import { told } from "../../../replays";
import { fan_replays, replays } from "../../../schema";

// a fan chart is named by its file's sha512
const Chart = v.union([
  v.object({ file: v.string() }),
  v.object({ id: v.string(), level: v.string() }),
]);

// every replay of a chart the player sent, for a game installed again to list the ones it lost
export default defineHandler(async (event) => {
  const { key, body } = await signedPlayer(event);
  const chart = signedJson(Chart, body);
  const rows = await ("file" in chart
    ? db
        .select({ replay: fan_replays.sha256, header: fan_replays.header })
        .from(fan_replays)
        .where(and(eq(fan_replays.key, key), eq(fan_replays.hash, chart.file)))
        .orderBy(desc(fan_replays.created))
    : db
        .select({ replay: replays.sha256, header: replays.header })
        .from(replays)
        .where(
          and(
            eq(replays.key, key),
            eq(replays.song, gameSongId(chart.id)),
            eq(replays.level, chart.level),
          ),
        )
        .orderBy(desc(replays.created)));
  return rows.map(({ replay, header }) => ({ replay, ...told(header, header.mods) }));
});

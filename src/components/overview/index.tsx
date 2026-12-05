import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { canonicalSongId, catalogCompatible, catalogSong, unknownSongIds } from "../../catalog";
import type { SaveDocumentV1 } from "../../document";
import { useT } from "../../i18n";
import { blankChart, type ChartMetric, calculateRanking } from "../../metrics";
import { countLevels, LEVELS, type LevelName } from "../../modules";
import type { PlayerProfile } from "../../plays";
import { useSave } from "../../save-context";
import { FriendsOnline } from "../friends";
import { Card, RecentActivity, RecentPlays } from "../player";
import { Share } from "../primitives";
import { BestList } from "./best-list";
import { ChartDetail } from "./chart-detail";
import { NextTarget } from "./next-target";

/** An empty record for a catalog chart the player hasn't played, so the simulator can project it from zero. */
function unplayedChart(key: string): ChartMetric | undefined {
  const split = key.lastIndexOf(":");
  const song = catalogSong(key.slice(0, split));
  const levelIndex = LEVELS.indexOf(key.slice(split + 1) as LevelName);
  const constant = song?.constants[levelIndex];
  return song && levelIndex >= 0 && constant != null
    ? blankChart(song, levelIndex, constant)
    : undefined;
}

/** The player's card with the save's RKS and progress, as the game shows them, over the server's. */
function withSave(profile: PlayerProfile, document: SaveDocumentV1, rks: number): PlayerProfile {
  const progress = {
    challenge: document.gameProgress.challengeModeRank,
    levels: countLevels(document.songs),
  };
  return { ...profile, rks, progress };
}

/**
 * The Overview tab's content: hero + Best list + accuracy simulator + Next Target. A Phigros++ player's public profile
 * goes around it: their card in place of the hero, their RKS history, then their recent activity and plays.
 */
export function Overview({
  document,
  profile,
}: {
  document: SaveDocumentV1;
  profile?: PlayerProfile;
}) {
  const t = useT();
  const ranking = calculateRanking(document);
  const unknown = unknownSongIds(document.songs.map((song) => song.songId));
  const { chartKey, setChartKey, credential } = useSave();
  const [accuracy, setAccuracy] = useState("100.00");
  const playedChart = ranking.charts.find((record) => record.key === chartKey);
  const unplayed = playedChart ? undefined : unplayedChart(chartKey);
  const chart = playedChart ?? unplayed ?? ranking.charts[0];
  // the server's bests by chart, for their status and replay
  const bests = new Map(profile?.top.map((best) => [`${best.song}:${best.level}`, best]));
  const bestOf = (key: string) => {
    const split = key.lastIndexOf(":");
    return bests.get(`${canonicalSongId(key.slice(0, split))}${key.slice(split)}`);
  };
  function pick(key: string, nextAccuracy = "100.00") {
    setChartKey(key);
    setAccuracy(nextAccuracy);
  }

  return (
    <>
      {!catalogCompatible(document.summary?.gameVersion) && (
        <p className="warning">{t.overview.catalogDiffers}</p>
      )}
      {unknown.length > 0 && (
        <p className="warning">
          {(unknown.length === 1 ? t.overview.unknownIdOne : t.overview.unknownIdMany)(
            unknown.length,
            unknown.join(", "),
          )}
        </p>
      )}

      {profile && (
        <>
          <Card
            profile={withSave(profile, document, ranking.rankingScore)}
            money={document.gameProgress.money}
            synced={document.source.cloudUpdatedAt}
          >
            <Link
              to="/players/$id"
              params={{ id: profile.player.id }}
              search={{ public: true }}
              className="link-button"
            >
              {t.profile.asVisitors}
            </Link>
            <Share path={`/players/${profile.player.id}`} />
          </Card>
          <div className="profile-latest">
            <RecentPlays profile={profile} />
            <div>
              <RecentActivity profile={profile} />
              {credential && <FriendsOnline credential={credential} />}
            </div>
          </div>
        </>
      )}

      {chart ? (
        <div className="select-screen">
          <BestList
            ranking={ranking}
            selectedKey={chart.key}
            onPick={pick}
            verified={(key) => bestOf(key)?.status === "verified"}
          />
          <div className="detail-column">
            <ChartDetail
              ranking={ranking}
              chart={chart}
              unplayed={!!unplayed}
              accuracy={accuracy}
              onAccuracy={setAccuracy}
              onPick={pick}
              best={bestOf(chart.key)}
            />
            <NextTarget ranking={ranking} onPick={pick} />
          </div>
        </div>
      ) : (
        <p className="panel meta">{t.profile.nothingPlayed}</p>
      )}
    </>
  );
}

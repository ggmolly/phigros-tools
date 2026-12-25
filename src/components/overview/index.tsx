import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { catalogCompatible, catalogSong, unknownSongIds } from "../../catalog";
import { byKey } from "../../chartSimilarity";
import type { SaveDocumentV1 } from "../../document";
import { useT } from "../../i18n";
import { blankChart, type ChartMetric, calculateRanking } from "../../metrics";
import { countLevels, LEVELS, type LevelName } from "../../modules";
import type { PlayerProfile } from "../../plays";
import { useSave } from "../../save-context";
import { FavouritesPanel, OwnFavourites } from "../favourites";
import { Card, RecentActivity, RecentPlays, TopPlays } from "../player";
import { Loading, Share } from "../primitives";
import { B30Image } from "./b30-image";
import { BestList } from "./best-list";
import { ChartDetail } from "./chart-detail";
import { NextTarget } from "./next-target";

// an empty record for an unplayed chart, so the simulator can project it from zero
function unplayedChart(key: string): ChartMetric | undefined {
  const split = key.lastIndexOf(":");
  const song = catalogSong(key.slice(0, split));
  const levelIndex = LEVELS.indexOf(key.slice(split + 1) as LevelName);
  const constant = song?.constants[levelIndex];
  return song && levelIndex >= 0 && constant != null
    ? blankChart(song, levelIndex, constant)
    : undefined;
}

// the save's RKS and progress win over the server's, as the game shows them
function withSave(profile: PlayerProfile, document: SaveDocumentV1, rks: number): PlayerProfile {
  const progress = {
    challenge: document.gameProgress.challengeModeRank,
    levels: countLevels(document.songs),
  };
  return { ...profile, rks, progress };
}

export function Overview({
  document,
  profile,
  pending,
}: {
  document: SaveDocumentV1;
  profile?: PlayerProfile;
  // the profile is on its way, its place is kept
  pending?: boolean;
}) {
  const t = useT();
  const ranking = calculateRanking(document);
  const unknown = unknownSongIds(document.songs.map((song) => song.songId));
  const { chartKey, setChartKey, account } = useSave();
  const [accuracy, setAccuracy] = useState("100.00");
  const playedChart = ranking.charts.find((record) => record.key === chartKey);
  const unplayed = playedChart ? undefined : unplayedChart(chartKey);
  const chart = playedChart ?? unplayed ?? ranking.charts[0];
  const bests = new Map(profile?.top.map((best) => [`${best.song}:${best.level}`, best]));
  const bestOf = (key: string) => byKey(bests, key);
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
            <B30Image profile={profile} />
            <Share path={`/players/${profile.player.id}`} />
          </Card>
          <div className="profile-latest">
            <RecentPlays profile={profile} />
            <div>
              <RecentActivity profile={profile} />
            </div>
          </div>
          <TopPlays profile={profile} />
          {account ? (
            <OwnFavourites profile={profile} />
          ) : (
            !!profile.favourites?.length && (
              <FavouritesPanel player={profile.player.id} songs={profile.favourites} />
            )
          )}
        </>
      )}
      {!profile && pending && <Loading className="panel meta" />}

      {chart ? (
        <div className="select-screen">
          <BestList
            ranking={ranking}
            selectedKey={chart.key}
            onPick={pick}
            verified={(key) => ["verified", "outdated"].includes(bestOf(key)?.status ?? "")}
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

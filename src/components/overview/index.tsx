import { Empty, Play } from "judgeline";
import { useState } from "react";
import { catalogCompatible, catalogSong, unknownSongIds } from "../../catalog";
import { byKey } from "../../chartSimilarity";
import type { SaveDocumentV1 } from "../../document";
import { useT } from "../../i18n";
import { blankChart, type ChartMetric, calculateRanking } from "../../metrics";
import { countLevels, LEVELS, type LevelName } from "../../modules";
import type { PlayerProfile } from "../../plays";
import { type Records, useSave } from "../../save-context";
import { OwnFavourites } from "../favourites";
import { ToButton } from "../links";
import { Card, RecentActivity, RecentPlays, TopPlays } from "../player";
import { Section, Share } from "../primitives";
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
  records,
  document,
  profile,
}: {
  records: Records;
  document?: SaveDocumentV1;
  profile: PlayerProfile;
}) {
  const t = useT();
  const ranking = calculateRanking(records);
  const unknown = unknownSongIds(records.songs.map((song) => song.songId));
  const { chartKey, setChartKey } = useSave();
  const [accuracy, setAccuracy] = useState("100.00");
  const playedChart = ranking.charts.find((record) => record.key === chartKey);
  const unplayed = playedChart ? undefined : unplayedChart(chartKey);
  const chart = playedChart ?? unplayed ?? ranking.charts[0];
  const bests = new Map(profile.top.map((best) => [`${best.song}:${best.level}`, best]));
  const bestOf = (key: string) => byKey(bests, key);
  function pick(key: string, nextAccuracy = "100.00") {
    setChartKey(key);
    setAccuracy(nextAccuracy);
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4.5">
      {!catalogCompatible(records.summary?.gameVersion) && (
        <Section className="text-perfect">{t.overview.catalogDiffers}</Section>
      )}
      {unknown.length > 0 && (
        <Section className="text-perfect">
          {(unknown.length === 1 ? t.overview.unknownIdOne : t.overview.unknownIdMany)(
            unknown.length,
            unknown.join(", "),
          )}
        </Section>
      )}

      <Card
        profile={document ? withSave(profile, document, ranking.rankingScore) : profile}
        money={document?.gameProgress.money}
        synced={document?.source.cloudUpdatedAt}
      >
        <ToButton
          look="glass"
          to="/players/$id"
          params={{ id: profile.player.id }}
          search={{ public: true }}
        >
          {t.profile.asVisitors}
        </ToButton>
        <B30Image profile={profile} />
        <Share path={`/players/${profile.player.id}`} />
      </Card>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,30rem),1fr))] items-start gap-4.5 empty:hidden">
        <RecentPlays profile={profile} />
        <RecentActivity profile={profile} />
      </div>
      <TopPlays profile={profile} />
      <OwnFavourites profile={profile} />

      {chart ? (
        <div className="grid items-start gap-4.5 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-7">
          <BestList
            ranking={ranking}
            selectedKey={chart.key}
            onPick={pick}
            verified={(key) => ["verified", "outdated"].includes(bestOf(key)?.status ?? "")}
          />
          <div className="grid min-w-0 gap-4.5">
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
        <Section>
          <Empty>
            <Play />
            {t.profile.nothingPlayed}
          </Empty>
        </Section>
      )}
    </div>
  );
}

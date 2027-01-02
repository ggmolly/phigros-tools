"use no memo";

import { catalogSong } from "../../src/catalog";
import { avatarUrl } from "../../src/components/primitives";
import type { DiscordSettings } from "../../src/discord";
import { LEVELS } from "../../src/modules";
import { CARDS, type PlayerName, type PlayerProfile } from "../../src/plays";
import { cached } from "../cache";
import { WORDS } from "../interactions/words";
import {
  DIM,
  drawn,
  ellipsis,
  FAINT,
  Frame,
  Level,
  Para,
  type Picture,
  picture,
  Ribbon,
  render,
  row,
  Slanted,
  tileOf,
} from "./draw";
import { backdropOf, Stars, type Theme, themeOf } from "./theme";

const ROWS = 10;
const COLUMNS = 3;
const ROW_H = 48;
const GAP = 10;
const COLUMN_W = 464;
const COVER_W = 86;

export interface FavouritesInput {
  theme: Theme;
  player: PlayerName;
  // the last starred first, ROWS * COLUMNS at most
  songs: string[];
  total: number;
}

function Song({ id, place, cover }: { id: string; place: number; cover?: Picture }) {
  const song = catalogSong(id)!;
  // the hardest chart, the one a song is known by
  const index = song.constants.findLastIndex((constant) => constant != null);
  const level = LEVELS[index]!;
  return (
    <Para fill="rgba(8,4,12,.62)" style={{ width: COLUMN_W, height: ROW_H }}>
      {cover ? (
        <Slanted src={cover} width={COVER_W} height={ROW_H} />
      ) : (
        <div style={{ width: COVER_W, flexShrink: 0 }} />
      )}
      <span style={{ width: 40, marginLeft: 6, fontSize: 15, color: FAINT, flexShrink: 0 }}>
        {place + 1}
      </span>
      <div style={{ display: "flex", flexDirection: "column", width: 214 }}>
        <span style={{ ...ellipsis, fontSize: 19, lineHeight: 1.15 }}>{song.title}</span>
        <span style={{ ...ellipsis, fontSize: 13, lineHeight: 1.2, color: DIM }}>
          {song.artist}
        </span>
      </div>
      <div style={{ display: "flex", marginLeft: "auto", marginRight: 22 }}>
        <Level level={level} text={`${level} ${song.constants[index]!.toFixed(1)}`} width={88} />
      </div>
    </Para>
  );
}

const renderFavouritesCard = cached(async (input: FavouritesInput) => {
  const { width, height } = CARDS.player;
  const [backdrop, avatar, covers] = await Promise.all([
    backdropOf(input.theme, width),
    picture(avatarUrl(input.player.avatar), "avatar"),
    Promise.all(input.songs.map(tileOf)),
  ]);
  const c = WORDS.card;
  return render(
    <Frame date={new Date()} backdrop={backdrop} width={width} height={height}>
      {input.theme.stars && <Stars seed={input.player.id} width={width} height={height} />}
      <div style={{ ...row, gap: 32, marginTop: 20 }}>
        <Ribbon player={input.player} avatar={avatar} width={820} />
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 44, fontWeight: 500 }}>{c.favourites}</span>
          <span style={{ fontSize: 20, color: DIM }}>
            {c.favouriteCount(input.songs.length, input.total)}
          </span>
        </div>
      </div>
      {/* the game's song list, read down each column */}
      <div style={{ display: "flex", gap: 40, marginLeft: 64, marginTop: 32 }}>
        {Array.from({ length: COLUMNS }, (_, column) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the columns never move
          <div key={column} style={{ display: "flex", flexDirection: "column", gap: GAP }}>
            {input.songs.slice(column * ROWS, (column + 1) * ROWS).map((id, i) => (
              <Song key={id} id={id} place={column * ROWS + i} cover={covers[column * ROWS + i]} />
            ))}
          </div>
        ))}
      </div>
    </Frame>,
    CARDS.player,
  );
}, drawn);

// colored by the last starred song unless the viewer's /settings say otherwise, the same for the bot and previews
export function favouritesCard(profile: PlayerProfile, settings: DiscordSettings = {}) {
  const all = profile.favourites!;
  const songs = all.slice(0, ROWS * COLUMNS);
  return renderFavouritesCard({
    theme: themeOf({ ...settings, background: settings.background ?? songs[0] }, profile),
    player: profile.player,
    songs,
    total: all.length,
  });
}

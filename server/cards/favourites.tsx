"use no memo";

import { catalogSong } from "../../src/catalog";
import type { DiscordSettings } from "../../src/discord";
import { LEVELS } from "../../src/modules";
import { CARDS, type PlayerName, type PlayerProfile } from "../../src/plays";
import { WORDS } from "../interactions/words";
import { render } from "./art";
import {
  column,
  coverOf,
  DIM,
  drawn,
  ellipsis,
  FAINT,
  Level,
  PANEL,
  Para,
  Ribbon,
  row,
  Slanted,
} from "./draw";
import { type Theme, Themed, themeOf } from "./theme";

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

function Song({ id, place }: { id: string; place: number }) {
  const song = catalogSong(id)!;
  // the hardest chart, the one a song is known by
  const index = song.constants.findLastIndex((constant) => constant != null);
  const level = LEVELS[index]!;
  return (
    <Para fill={PANEL} style={{ width: COLUMN_W, height: ROW_H }}>
      <Slanted src={coverOf(id)} width={COVER_W} height={ROW_H} />
      <span style={{ width: 40, marginLeft: 6, fontSize: 15, color: FAINT, flexShrink: 0 }}>
        {place + 1}
      </span>
      <div style={{ ...column, width: 214 }}>
        <span style={{ ...ellipsis, fontSize: 19, lineHeight: 1.15 }}>{song.title}</span>
        <span style={{ ...ellipsis, fontSize: 13, lineHeight: 1.2, color: DIM }}>
          {song.artist}
        </span>
      </div>
      <div style={{ display: "flex", marginLeft: "auto", marginRight: 22 }}>
        <Level level={level} constant={song.constants[index]!} />
      </div>
    </Para>
  );
}

const renderFavouritesCard = drawn("renderFavouritesCard", (input: FavouritesInput) => {
  const c = WORDS.card;
  return render(
    <Themed theme={input.theme} seed={input.player.id} {...CARDS.player}>
      <div style={{ ...row, gap: 32, marginTop: 20 }}>
        <Ribbon player={input.player} width={820} />
        <div style={{ ...column, gap: 4 }}>
          <span style={{ fontSize: 44, fontWeight: 500 }}>{c.favourites}</span>
          <span style={{ fontSize: 20, color: DIM }}>
            {c.favouriteCount(input.songs.length, input.total)}
          </span>
        </div>
      </div>
      {/* the game's song list, read down each column */}
      <div style={{ display: "flex", gap: 40, marginLeft: 64, marginTop: 32 }}>
        {Array.from({ length: COLUMNS }, (_, at) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the columns never move
          <div key={at} style={{ ...column, gap: GAP }}>
            {input.songs.slice(at * ROWS, (at + 1) * ROWS).map((id, i) => (
              <Song key={id} id={id} place={at * ROWS + i} />
            ))}
          </div>
        ))}
      </div>
    </Themed>,
    CARDS.player,
  );
});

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

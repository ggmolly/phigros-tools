import type { CatalogFile, CustomSong } from "./catalog";
import type { ChartStats } from "./chartStats";
import type { KeysFile } from "./unlocks";

// see the README's Data, the browser gets it from /game.json without the server-only fields
export interface Game {
  version: string;
  files: string;
  catalog: CatalogFile;
  customs: CustomSong[];
  palettes: Record<string, string[]>;
  avatars: Record<string, string>;
  keys: KeysFile;
  // server only
  accents?: Record<string, string>;
  chartStats?: Record<string, (ChartStats | null)[]>;
  // a custom song's by the url of its folder, by CUSTOM_LEVELS
  customStats?: Record<string, (ChartStats | null)[]>;
}

// on globalThis: the server's routes and its page renderer are bundled apart, each with its own copy of this module
type Store = { game?: Game; listeners: ((game: Game) => void)[] };
const shared = globalThis as { phigrosGame?: Store };
shared.phigrosGame ??= { listeners: [] };
const store = shared.phigrosGame;

export const game = (): Game => store.game!;

export const gameFile = (path: string) => `${path}?v=${game().files}`;

export const chartDataFile = (song: string, level: string) =>
  gameFile(`/chart-data/${encodeURIComponent(song)}/${level}.phc`);

export const fetchBytes = (url: string) =>
  fetch(url).then((res) =>
    res.ok
      ? res.arrayBuffer().then((data) => new Uint8Array(data))
      : Promise.reject(new Error(`HTTP ${res.status}`)),
  );

// runs now if the game is known, then each time it changes
export function onGame(listener: (game: Game) => void) {
  store.listeners.push(listener);
  if (store.game) listener(store.game);
}

export function setGame(next: Game) {
  store.game = next;
  for (const listener of store.listeners) listener(next);
}

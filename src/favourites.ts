import { request, type Signer } from "./phigrospp";

/**
 * The favourite songs of the Phigros++ profile a browser is signed in to (server/favourites.ts): the same list as the
 * game's, through requests signed by the browser's key. `POST /api/favourites` lists them, the last starred first,
 * `PUT` stars a song (`+<id>`) or takes its star away (`-<id>`). Both answer the list as it is then.
 */

export const listFavourites = (signer: Signer) =>
  request<string[]>(signer, "POST", "/api/favourites");

export const starSong = (signer: Signer, song: string, star: boolean) =>
  request<string[]>(signer, "PUT", "/api/favourites", `${star ? "+" : "-"}${song}`);

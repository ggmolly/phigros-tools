import { request, type Signer } from "./phigrospp";

export const listFavourites = (signer: Signer) =>
  request<string[]>(signer, "POST", "/api/favourites");

export const starSong = (signer: Signer, song: string, star: boolean) =>
  request<string[]>(signer, "PUT", "/api/favourites", `${star ? "+" : "-"}${song}`);

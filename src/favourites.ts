import { request, type Signer } from "./phigrospp";

export const starSong = (signer: Signer, song: string, star: boolean) =>
  request<string[]>(signer, "PUT", "/api/favourites", `${star ? "+" : "-"}${song}`);

export const hideFavourites = (signer: Signer, hidden: boolean) =>
  request<{ hidden: boolean }>(signer, "PATCH", "/api/favourites", JSON.stringify({ hidden }));

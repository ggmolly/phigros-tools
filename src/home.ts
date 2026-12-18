import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import type { SaveDocumentV1 } from "./document";
import { api, type PlayerProfile } from "./plays";

export interface Home {
  id: string;
  profile: PlayerProfile;
  document?: SaveDocumentV1;
  // their own, hidden or not, so the page renders with them
  favourites: string[];
}

export const HOME_PATH = "/api/home";

export const getHome = createServerFn({ method: "GET" }).handler(() =>
  api<Home>(HOME_PATH, { headers: { cookie: getRequestHeader("cookie") ?? "" } }),
);

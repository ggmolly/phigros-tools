import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import type { SaveDocumentV1 } from "./document";
import { api, type PlayerProfile } from "./plays";

export interface Home {
  id: string;
  profile: PlayerProfile;
  document?: SaveDocumentV1;
}

export const getHome = createServerFn({ method: "GET" }).handler(() =>
  api<Home>("/api/home", { headers: { cookie: getRequestHeader("cookie") ?? "" } }),
);

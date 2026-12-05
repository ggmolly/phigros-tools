import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { serverFetch } from "nitro/app";
import type { SaveDocumentV1 } from "./document";
import type { PlayerProfile } from "./plays";

export interface Home {
  id: string;
  profile: PlayerProfile;
  document?: SaveDocumentV1;
}

export const getHome = createServerFn({ method: "GET" }).handler(async () => {
  const response = await serverFetch("/api/home", {
    headers: { cookie: getRequestHeader("cookie") ?? "" },
  });
  return response.ok ? ((await response.json()) as Home) : null;
});

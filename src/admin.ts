import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { serverFetch } from "nitro/app";
import type { ASKED } from "../server/admin";

// only the types come from server/admin.ts
export type Asked = { [What in keyof typeof ASKED]: Awaited<ReturnType<(typeof ASKED)[What]>> };

export const getAdmin = createServerFn({ method: "GET" }).handler(async () => {
  const response = await serverFetch("/api/admin/state", {
    headers: { cookie: getRequestHeader("cookie") ?? "" },
  });
  return response.ok ? ((await response.json()) as Asked["state"]) : null;
});

import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import type { ASKED } from "../server/admin";
import { api } from "./plays";

// only the types come from server/admin.ts
export type Asked = { [What in keyof typeof ASKED]: Awaited<ReturnType<(typeof ASKED)[What]>> };

export const getAdmin = createServerFn({ method: "GET" }).handler(() =>
  api<Asked["state"]>("/api/admin/state", {
    headers: { cookie: getRequestHeader("cookie") ?? "" },
  }),
);

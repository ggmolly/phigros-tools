// in the order their tags show
export const ROLES = ["admin", "supporter"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_TAGS: Record<Role, string> = { admin: "admin", supporter: "<3" };

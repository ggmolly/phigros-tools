// in the order their tags show
export const ROLES = ["admin"] as const;
export type Role = (typeof ROLES)[number];

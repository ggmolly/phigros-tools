// in the order their tags show
export const ROLES = ["admin", "supporter"] as const;
export type Role = (typeof ROLES)[number];
// drawn by the site and by the game, which asks for them (server/routes/api/roles.get.ts)
export const ROLE_TAGS: Record<Role, { label: string; colour: `#${string}` }> = {
  admin: { label: "ADMIN", colour: "#c43a33" },
  supporter: { label: "<3", colour: "#d63384" },
};

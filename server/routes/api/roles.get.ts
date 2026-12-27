import { defineHandler } from "nitro/h3";
import { ROLE_TAGS, ROLES } from "../../../src/roles";

// how the roles' tags look, in the order they show, so the game draws a new one without a release
export default defineHandler(() => ROLES.map((role) => ({ role, ...ROLE_TAGS[role] })));

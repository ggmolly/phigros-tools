import { defineHandler } from "nitro/h3";
import { answer } from "../../mcp";

// the admins' MCP server (server/mcp.ts)
export default defineHandler(answer);

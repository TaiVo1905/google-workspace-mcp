import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { getAuthClient } from "../auth/google-auth.js";
import { registerGmailTools } from "./tools/gmail.js";
import { registerCalendarTools } from "./tools/calendar.js";
import { registerSheetsTools } from "./tools/sheets.js";
import { registerDriveDocsTools } from "./tools/drive-docs.js";

export const server = new McpServer({
  name: "google-workspace-mcp",
  version: "1.0.0"
});

export async function initMcpServer() {
  const authClient = await getAuthClient();
  
  registerGmailTools(server, authClient);
  registerCalendarTools(server, authClient);
  registerSheetsTools(server, authClient);
  registerDriveDocsTools(server, authClient);

  return server;
}

// Allow running as a standalone MCP server via stdio
if (process.argv[1] && process.argv[1].includes('server.ts')) {
  initMcpServer().then(async (srv) => {
    const transport = new StdioServerTransport();
    await srv.connect(transport);
  }).catch(console.error);
}

import { config } from "./config.js";
import { logger } from "./utils/logger.js";
import { initMcpServer } from "./mcp/server.js";
import { bot } from "./telegram/bot.js";
import { getAuthClient } from "./auth/google-auth.js";

async function bootstrap() {
  logger.info("Starting Google Workspace MCP + Telegram Bot System...");

  // 1. Ensure authenticated
  logger.info("Initializing Google OAuth2...");
  const authClient = await getAuthClient();
  logger.info("Google OAuth2 successfully authenticated.");

  // 2. Initialize MCP server and register tools
  logger.info("Initializing MCP Server & Tools...");
  await initMcpServer();
  logger.info("MCP Server tools registered.");

  // 3. Start Telegram Bot
  logger.info("Starting Telegram Bot...");
  
  // Set up graceful shutdown
  process.once("SIGINT", () => bot.stop());
  process.once("SIGTERM", () => bot.stop());

  await bot.start({
    onStart: (botInfo) => {
      logger.info(`✅ Bot successfully started as @${botInfo.username}`);
      logger.info(`Listening for messages from allowed users: ${config.ALLOWED_USER_IDS.join(', ')}`);
    }
  });
}

bootstrap().catch((error) => {
  logger.error("Failed to start the application:", error);
  process.exit(1);
});

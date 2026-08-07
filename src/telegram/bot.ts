import { Bot, Context, NextFunction } from "grammy";
import { config } from "../config.js";
import { logger } from "../utils/logger.js";
import { processUserMessage, clearChatSession } from "../agent/gemini-client.js";

export const bot = new Bot(config.TELEGRAM_BOT_TOKEN);

// Security Middleware: Only allow ALLOWED_USER_IDS
async function authMiddleware(ctx: Context, next: NextFunction) {
  const userId = ctx.from?.id;
  if (!userId || !config.ALLOWED_USER_IDS.includes(userId)) {
    logger.warn(`Unauthorized access attempt from User ID: ${userId}`);
    await ctx.reply("Xin lỗi, bạn không có quyền sử dụng bot này.");
    return;
  }
  await next();
}

bot.use(authMiddleware);

// Commands
bot.command("start", async (ctx) => {
  await ctx.reply(
    "👋 Chào bạn! Tôi là trợ lý AI quản lý Google Workspace của bạn.\n\n" +
    "Bạn có thể yêu cầu tôi:\n" +
    "📧 Đọc email chưa đọc, gửi email, tìm email\n" +
    "📅 Xem lịch, tìm giờ rảnh, tạo lịch hẹn\n" +
    "📊 Đọc hoặc thêm dữ liệu vào Sheets\n" +
    "📁 Tìm file trên Drive hoặc đọc nội dung Docs\n\n" +
    "Hãy gõ lệnh /help để xem chi tiết hoặc nhắn yêu cầu trực tiếp cho tôi!"
  );
});

bot.command("help", async (ctx) => {
  await ctx.reply(
    "🆘 **Hướng dẫn sử dụng:**\n\n" +
    "- Cứ nhắn tin tự nhiên bằng Tiếng Việt.\n" +
    "- Tôi sẽ tự động gọi các công cụ (tools) cần thiết.\n" +
    "- Gõ /clear để xóa lịch sử cuộc trò chuyện (reset ngữ cảnh).\n\n" +
    "Ví dụ:\n" +
    "_\"Có email nào quan trọng hôm nay không?\"_\n" +
    "_\"Tìm 2 tiếng trống tuần tới để code\"_\n"
  , { parse_mode: "Markdown" });
});

bot.command("clear", async (ctx) => {
  const chatId = ctx.chat.id;
  clearChatSession(chatId);
  await ctx.reply("Đã xóa lịch sử cuộc trò chuyện. Hãy bắt đầu một chủ đề mới!");
});

// Text Message Handler
bot.on("message:text", async (ctx) => {
  const chatId = ctx.chat.id;
  const userMessage = ctx.message.text;

  // Send typing indicator
  await ctx.replyWithChatAction("typing");

  try {
    const responseText = await processUserMessage(chatId, userMessage);
    
    // Telegram has a 4096 character limit per message
    // We split the response if it's too long
    const chunkSize = 4000;
    for (let i = 0; i < responseText.length; i += chunkSize) {
      const chunk = responseText.slice(i, i + chunkSize);
      await ctx.reply(chunk);
    }
  } catch (error: any) {
    logger.error("Error handling message:", error);
    await ctx.reply("Xin lỗi, đã xảy ra lỗi khi xử lý yêu cầu của bạn.");
  }
});

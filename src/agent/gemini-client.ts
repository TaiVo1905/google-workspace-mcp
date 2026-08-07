import { GoogleGenerativeAI, ChatSession } from "@google/generative-ai";
import { config } from "../config.js";
import { logger } from "../utils/logger.js";
import { geminiToolDeclarations } from "./tool-bridge.js";
import { server } from "../mcp/server.js";

const genAI = new GoogleGenerativeAI(config.GEMINI_API_KEY);

const model = genAI.getGenerativeModel({
  model: "gemini-3.1-flash-lite",
  systemInstruction: `Bạn là trợ lý AI chuyên quản lý công việc trên Google Workspace (Gmail, Calendar, Sheets, Drive, Docs).
Hãy trả lời bằng Tiếng Việt một cách ngắn gọn, rõ ràng, và lịch sự.
Khi thực hiện các hành động có tính thay đổi dữ liệu như: gửi email, tạo lịch, thêm dòng vào sheet, HÃY luôn xác nhận với người dùng trước khi thực hiện, TRỪ KHI họ đã yêu cầu rõ ràng.
Thời gian và ngày hiện tại là: ${new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}. Múi giờ: Asia/Ho_Chi_Minh.`,
  tools: [
    {
      functionDeclarations: geminiToolDeclarations
    }
  ]
});

// A map to keep track of chat sessions per telegram chat ID
const chatSessions = new Map<number, ChatSession>();

export function getChatSession(chatId: number): ChatSession {
  if (!chatSessions.has(chatId)) {
    const session = model.startChat({
      history: [],
    });
    chatSessions.set(chatId, session);
  }
  return chatSessions.get(chatId)!;
}

export function clearChatSession(chatId: number) {
  chatSessions.delete(chatId);
}

export async function processUserMessage(chatId: number, userMessage: string): Promise<string> {
  const session = getChatSession(chatId);
  logger.info(`Processing message from ${chatId}: ${userMessage}`);

  try {
    let result = await session.sendMessage(userMessage);
    
    // Tool calling loop
    let calls = result.response.functionCalls();
    while (calls && calls.length > 0) {
      const functionResponses = [];

      for (const call of calls) {
        logger.info(`Executing tool: ${call.name}`, call.args);
        
        try {
          // Extract the registered tool from our McpServer instance
          const tool = (server as any)._registeredTools?.[call.name];
          if (!tool || !tool.handler) {
            throw new Error(`Tool ${call.name} not found in registered tools`);
          }
          // Execute the tool handler directly
          const toolResult = await tool.handler(call.args || {});

          // Extract text content from tool result
          let textContent = "";
          if (toolResult.content && toolResult.content.length > 0) {
            textContent = toolResult.content.map((c: any) => c.type === 'text' ? c.text : '').join('\n');
          } else {
            textContent = "Thành công (không có dữ liệu trả về).";
          }

          functionResponses.push({
            functionResponse: {
              name: call.name,
              response: { result: textContent }
            }
          });
        } catch (error: any) {
          logger.error(`Error calling tool ${call.name}:`, error);
          functionResponses.push({
            functionResponse: {
              name: call.name,
              response: { error: error.message || String(error) }
            }
          });
        }
      }

      // Send the tool results back to Gemini to get the final response
      result = await session.sendMessage(functionResponses);
      calls = result.response.functionCalls();
    }

    return result.response.text() || "Không có phản hồi.";
  } catch (error: any) {
    logger.error("Error in processUserMessage:", error);
    return `Đã xảy ra lỗi khi xử lý tin nhắn: ${error.message}`;
  }
}

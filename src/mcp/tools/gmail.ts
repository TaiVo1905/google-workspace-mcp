import { McpServer } from "@modelcontextprotocol/server";
import { google } from "googleapis";
import { z } from "zod";
import { OAuth2Client } from "google-auth-library";

export function registerGmailTools(server: McpServer, authClient: OAuth2Client) {
  const gmail = google.gmail({ version: "v1", auth: authClient });

  // 1. get_unread_emails
  server.registerTool(
    "get_unread_emails",
    {
      description: "Lấy danh sách email chưa đọc. Trả về sender, subject, snippet, date.",
      inputSchema: z.object({
      maxResults: z.number().optional().default(10).describe("Số lượng email tối đa cần lấy")
    }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ maxResults }) => {
      try {
        const res = await gmail.users.messages.list({
          userId: "me",
          q: "is:unread",
          maxResults,
        });

        const messages = res.data.messages || [];
        if (messages.length === 0) {
          return { content: [{ type: "text", text: "Không có email chưa đọc." }] };
        }

        const emails = await Promise.all(
          messages.map(async (msg) => {
            if (!msg.id) return null;
            const detail = await gmail.users.messages.get({
              userId: "me",
              id: msg.id,
              format: "metadata",
              metadataHeaders: ["From", "Subject", "Date"],
            });
            
            const headers = detail.data.payload?.headers;
            const subject = headers?.find((h) => h.name === "Subject")?.value || "No Subject";
            const from = headers?.find((h) => h.name === "From")?.value || "Unknown";
            const date = headers?.find((h) => h.name === "Date")?.value || "";

            return {
              id: msg.id,
              from,
              subject,
              date,
              snippet: detail.data.snippet,
            };
          })
        );

        return {
          content: [{ type: "text", text: JSON.stringify(emails.filter(Boolean), null, 2) }]
        };
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [{ type: "text", text: `Error: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // 2. search_emails
  server.registerTool(
    "search_emails",
    {
      description: "Tìm email theo từ khóa. Hỗ trợ Gmail search syntax.",
      inputSchema: z.object({
      query: z.string().describe("Từ khóa tìm kiếm (VD: 'from:boss@company.com is:unread')"),
      maxResults: z.number().optional().default(10).describe("Số lượng email tối đa cần lấy")
    }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ query, maxResults }) => {
      try {
        const res = await gmail.users.messages.list({
          userId: "me",
          q: query,
          maxResults,
        });

        const messages = res.data.messages || [];
        if (messages.length === 0) {
          return { content: [{ type: "text", text: `Không tìm thấy email nào khớp với '${query}'.` }] };
        }

        const emails = await Promise.all(
          messages.map(async (msg) => {
            if (!msg.id) return null;
            const detail = await gmail.users.messages.get({
              userId: "me",
              id: msg.id,
              format: "metadata",
              metadataHeaders: ["From", "Subject", "Date"],
            });
            
            const headers = detail.data.payload?.headers;
            const subject = headers?.find((h) => h.name === "Subject")?.value || "No Subject";
            const from = headers?.find((h) => h.name === "From")?.value || "Unknown";
            const date = headers?.find((h) => h.name === "Date")?.value || "";

            return {
              id: msg.id,
              from,
              subject,
              date,
              snippet: detail.data.snippet,
            };
          })
        );

        return {
          content: [{ type: "text", text: JSON.stringify(emails.filter(Boolean), null, 2) }]
        };
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [{ type: "text", text: `Error: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // 3. get_email_detail
  server.registerTool(
    "get_email_detail",
    {
      description: "Đọc chi tiết nội dung một email cụ thể.",
      inputSchema: z.object({
      id: z.string().describe("ID của email cần đọc")
    }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ id }) => {
      try {
        const res = await gmail.users.messages.get({
          userId: "me",
          id,
          format: "full",
        });

        // Helper to extract plain text body
        const getBody = (payload: any): string => {
          if (!payload) return "";
          if (payload.mimeType === "text/plain" && payload.body?.data) {
            return Buffer.from(payload.body.data, "base64").toString("utf-8");
          }
          if (payload.parts) {
            for (const part of payload.parts) {
              const body = getBody(part);
              if (body) return body;
            }
          }
          return "";
        };

        const bodyText = getBody(res.data.payload);
        return {
          content: [{ type: "text", text: bodyText || res.data.snippet || "Không thể đọc nội dung" }]
        };
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [{ type: "text", text: `Error: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // 4. draft_email
  server.registerTool(
    "draft_email",
    {
      description: "Tạo email nháp lưu vào thư mục Drafts.",
      inputSchema: z.object({
      to: z.string().describe("Địa chỉ email người nhận"),
      subject: z.string().describe("Tiêu đề email"),
      body: z.string().describe("Nội dung email (text)")
    }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ to, subject, body }) => {
      try {
        const utf8Subject = `=?utf-8?B?${Buffer.from(subject).toString('base64')}?=`;
        const messageParts = [
          `To: ${to}`,
          `Subject: ${utf8Subject}`,
          'MIME-Version: 1.0',
          'Content-Type: text/plain; charset="UTF-8"',
          '',
          body
        ];
        
        const message = messageParts.join('\n');
        const encodedMessage = Buffer.from(message).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

        const res = await gmail.users.drafts.create({
          userId: "me",
          requestBody: {
            message: {
              raw: encodedMessage
            }
          }
        });

        return {
          content: [{ type: "text", text: `Đã tạo email nháp thành công. Draft ID: ${res.data.id}` }]
        };
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [{ type: "text", text: `Error: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // 5. send_email
  server.registerTool(
    "send_email",
    {
      description: "Gửi email trực tiếp cho người nhận.",
      inputSchema: z.object({
      to: z.string().describe("Địa chỉ email người nhận"),
      subject: z.string().describe("Tiêu đề email"),
      body: z.string().describe("Nội dung email (text)")
    }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({ to, subject, body }) => {
      try {
        const utf8Subject = `=?utf-8?B?${Buffer.from(subject).toString('base64')}?=`;
        const messageParts = [
          `To: ${to}`,
          `Subject: ${utf8Subject}`,
          'MIME-Version: 1.0',
          'Content-Type: text/plain; charset="UTF-8"',
          '',
          body
        ];
        
        const message = messageParts.join('\n');
        const encodedMessage = Buffer.from(message).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

        const res = await gmail.users.messages.send({
          userId: "me",
          requestBody: {
            raw: encodedMessage
          }
        });

        return {
          content: [{ type: "text", text: `Đã gửi email thành công. Message ID: ${res.data.id}` }]
        };
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [{ type: "text", text: `Error: ${message}` }],
          isError: true,
        };
      }
    }
  );
}

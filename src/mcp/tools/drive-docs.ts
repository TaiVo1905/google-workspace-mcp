import { McpServer } from "@modelcontextprotocol/server";
import { google } from "googleapis";
import { z } from "zod";
import { OAuth2Client } from "google-auth-library";

export function registerDriveDocsTools(server: McpServer, authClient: OAuth2Client) {
  const drive = google.drive({ version: "v3", auth: authClient });
  const docs = google.docs({ version: "v1", auth: authClient });

  // 1. search_drive_files
  server.registerTool(
    "search_drive_files",
    {
      description: "Tìm kiếm file trên Google Drive theo tên hoặc loại.",
      inputSchema: z.object({
      query: z.string().describe("Từ khóa tìm kiếm (VD: 'name contains \"Báo cáo\"' hoặc 'mimeType=\"application/vnd.google-apps.document\"')"),
      maxResults: z.number().optional().default(10).describe("Số lượng tối đa")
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
        const res = await drive.files.list({
          q: query,
          pageSize: maxResults,
          fields: "files(id, name, mimeType, webViewLink, modifiedTime)",
        });

        const files = res.data.files || [];
        if (files.length === 0) {
          return { content: [{ type: "text", text: "Không tìm thấy file nào khớp với tìm kiếm." }] };
        }

        return {
          content: [{ type: "text", text: JSON.stringify(files, null, 2) }]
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

  // 2. read_doc_content
  server.registerTool(
    "read_doc_content",
    {
      description: "Đọc nội dung văn bản từ Google Docs.",
      inputSchema: z.object({
      documentId: z.string().describe("ID của tài liệu Docs (lấy từ URL)"),
    }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ documentId }) => {
      try {
        const res = await docs.documents.get({
          documentId,
        });

        const body = res.data.body;
        if (!body || !body.content) {
          return { content: [{ type: "text", text: "Tài liệu rỗng hoặc không thể đọc." }] };
        }

        let textContent = "";
        for (const element of body.content) {
          if (element.paragraph?.elements) {
            for (const paraElement of element.paragraph.elements) {
              if (paraElement.textRun?.content) {
                textContent += paraElement.textRun.content;
              }
            }
          }
        }

        return {
          content: [{ type: "text", text: textContent.trim() }]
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

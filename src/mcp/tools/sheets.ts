import { McpServer } from "@modelcontextprotocol/server";
import { google } from "googleapis";
import { z } from "zod";
import { OAuth2Client } from "google-auth-library";

export function registerSheetsTools(server: McpServer, authClient: OAuth2Client) {
  const sheets = google.sheets({ version: "v4", auth: authClient });

  // 1. read_sheet
  server.registerTool(
    "read_sheet",
    {
      description: "Đọc dữ liệu từ Google Spreadsheet.",
      inputSchema: z.object({
      spreadsheetId: z.string().describe("ID của spreadsheet (lấy từ URL)"),
      range: z.string().describe("Phạm vi cần đọc (VD: 'Sheet1!A1:D10')"),
    }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ spreadsheetId, range }) => {
      try {
        const res = await sheets.spreadsheets.values.get({
          spreadsheetId,
          range,
        });

        const rows = res.data.values;
        if (!rows || rows.length === 0) {
          return { content: [{ type: "text", text: "Không tìm thấy dữ liệu." }] };
        }

        return {
          content: [{ type: "text", text: JSON.stringify(rows, null, 2) }]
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

  // 2. append_sheet_row
  server.registerTool(
    "append_sheet_row",
    {
      description: "Thêm dòng mới vào cuối bảng tính (append data).",
      inputSchema: z.object({
      spreadsheetId: z.string().describe("ID của spreadsheet (lấy từ URL)"),
      range: z.string().describe("Phạm vi tính toán (VD: 'Sheet1!A1')"),
      values: z.array(z.array(z.any())).describe("Mảng 2D chứa các dòng và cột dữ liệu (VD: [['value1', 'value2']])"),
    }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ spreadsheetId, range, values }) => {
      try {
        const res = await sheets.spreadsheets.values.append({
          spreadsheetId,
          range,
          valueInputOption: "USER_ENTERED",
          requestBody: {
            values,
          }
        });

        return {
          content: [{ type: "text", text: `Đã thêm ${res.data.updates?.updatedRows || 0} dòng thành công.` }]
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

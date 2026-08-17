import { McpServer } from "@modelcontextprotocol/server";
import { google } from "googleapis";
import { z } from "zod";
import { OAuth2Client } from "google-auth-library";

export function registerCalendarTools(server: McpServer, authClient: OAuth2Client) {
  const calendar = google.calendar({ version: "v3", auth: authClient });

  // 1. get_calendar_events
  server.registerTool(
    "get_calendar_events",
    {
      description: "Lấy sự kiện lịch trong khoảng thời gian xác định (ISO 8601 strings).",
      inputSchema: z.object({
      timeMin: z.string().describe("Thời gian bắt đầu (ISO string)"),
      timeMax: z.string().describe("Thời gian kết thúc (ISO string)"),
      maxResults: z.number().optional().default(10).describe("Số sự kiện tối đa")
    }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ timeMin, timeMax, maxResults }) => {
      try {
        const res = await calendar.events.list({
          calendarId: "primary",
          timeMin,
          timeMax,
          maxResults,
          singleEvents: true,
          orderBy: "startTime",
        });

        const events = res.data.items || [];
        if (events.length === 0) {
          return { content: [{ type: "text", text: "Không có sự kiện nào trong thời gian này." }] };
        }

        const formattedEvents = events.map(e => ({
          id: e.id,
          summary: e.summary,
          description: e.description,
          start: e.start?.dateTime || e.start?.date,
          end: e.end?.dateTime || e.end?.date,
          location: e.location,
          attendees: e.attendees?.map(a => a.email),
        }));

        return {
          content: [{ type: "text", text: JSON.stringify(formattedEvents, null, 2) }]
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

  // 2. find_free_slots
  server.registerTool(
    "find_free_slots",
    {
      description: "Tìm khoảng thời gian trống trong lịch (ISO 8601 strings).",
      inputSchema: z.object({
      timeMin: z.string().describe("Thời gian bắt đầu (ISO string)"),
      timeMax: z.string().describe("Thời gian kết thúc (ISO string)"),
    }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ timeMin, timeMax }) => {
      try {
        const res = await calendar.freebusy.query({
          requestBody: {
            timeMin,
            timeMax,
            items: [{ id: "primary" }]
          }
        });

        const busy = res.data.calendars?.["primary"]?.busy || [];
        if (busy.length === 0) {
          return { content: [{ type: "text", text: `Trống hoàn toàn từ ${timeMin} đến ${timeMax}` }] };
        }

        return {
          content: [{ type: "text", text: `Thời gian bận (Busy slots):\n${JSON.stringify(busy, null, 2)}\nHãy tự tính toán thời gian rảnh dựa trên khoảng bận này.` }]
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

  // 3. create_calendar_event
  server.registerTool(
    "create_calendar_event",
    {
      description: "Tạo sự kiện mới trên Google Calendar.",
      inputSchema: z.object({
      summary: z.string().describe("Tiêu đề sự kiện"),
      description: z.string().optional().describe("Mô tả sự kiện"),
      startTime: z.string().describe("Thời gian bắt đầu (ISO string)"),
      endTime: z.string().describe("Thời gian kết thúc (ISO string)"),
      attendees: z.array(z.string()).optional().describe("Danh sách email người tham dự")
    }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ summary, description, startTime, endTime, attendees }) => {
      try {
        const res = await calendar.events.insert({
          calendarId: "primary",
          sendUpdates: "all",
          requestBody: {
            summary,
            description,
            start: { dateTime: startTime },
            end: { dateTime: endTime },
            attendees: attendees ? attendees.map(email => ({ email })) : undefined,
          }
        });

        return {
          content: [{ type: "text", text: `Đã tạo sự kiện thành công! Event Link: ${res.data.htmlLink}` }]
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

  // 4. update_calendar_event
  server.registerTool(
    "update_calendar_event",
    {
      description: "Cập nhật thông tin sự kiện hiện có trên Google Calendar.",
      inputSchema: z.object({
      eventId: z.string().describe("ID của sự kiện cần cập nhật"),
      summary: z.string().optional().describe("Tiêu đề mới"),
      description: z.string().optional().describe("Mô tả mới"),
      startTime: z.string().optional().describe("Thời gian bắt đầu mới (ISO string)"),
      endTime: z.string().optional().describe("Thời gian kết thúc mới (ISO string)"),
      attendees: z.array(z.string()).optional().describe("Danh sách email người tham dự (ghi đè danh sách cũ)")
    }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ eventId, summary, description, startTime, endTime, attendees }) => {
      try {
        // First get existing event
        const event = await calendar.events.get({
          calendarId: "primary",
          eventId
        });

        const res = await calendar.events.patch({
          calendarId: "primary",
          eventId,
          sendUpdates: "all",
          requestBody: {
            summary: summary || event.data.summary,
            description: description || event.data.description,
            start: startTime ? { dateTime: startTime } : event.data.start,
            end: endTime ? { dateTime: endTime } : event.data.end,
            attendees: attendees ? attendees.map(email => ({ email })) : event.data.attendees,
          }
        });

        return {
          content: [{ type: "text", text: `Đã cập nhật sự kiện thành công! Event Link: ${res.data.htmlLink}` }]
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

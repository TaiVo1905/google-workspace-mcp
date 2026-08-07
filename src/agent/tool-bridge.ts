import { FunctionDeclaration, SchemaType } from "@google/generative-ai";

// We define the Gemini tool schemas here to match our MCP server tools.
// This is the bridge between Gemini's tool calling and our MCP tools.

export const geminiToolDeclarations: FunctionDeclaration[] = [
  // GMAIL TOOLS
  {
    name: "get_unread_emails",
    description: "Lấy danh sách email chưa đọc. Trả về sender, subject, snippet, date.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        maxResults: { type: SchemaType.NUMBER, description: "Số lượng email tối đa cần lấy" }
      }
    }
  },
  {
    name: "search_emails",
    description: "Tìm email theo từ khóa. Hỗ trợ Gmail search syntax.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        query: { type: SchemaType.STRING, description: "Từ khóa tìm kiếm" },
        maxResults: { type: SchemaType.NUMBER, description: "Số lượng email tối đa cần lấy" }
      },
      required: ["query"]
    }
  },
  {
    name: "get_email_detail",
    description: "Đọc chi tiết nội dung một email cụ thể.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        id: { type: SchemaType.STRING, description: "ID của email cần đọc" }
      },
      required: ["id"]
    }
  },
  {
    name: "draft_email",
    description: "Tạo email nháp lưu vào thư mục Drafts.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        to: { type: SchemaType.STRING, description: "Địa chỉ email người nhận" },
        subject: { type: SchemaType.STRING, description: "Tiêu đề email" },
        body: { type: SchemaType.STRING, description: "Nội dung email (text)" }
      },
      required: ["to", "subject", "body"]
    }
  },
  {
    name: "send_email",
    description: "Gửi email trực tiếp cho người nhận.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        to: { type: SchemaType.STRING, description: "Địa chỉ email người nhận" },
        subject: { type: SchemaType.STRING, description: "Tiêu đề email" },
        body: { type: SchemaType.STRING, description: "Nội dung email (text)" }
      },
      required: ["to", "subject", "body"]
    }
  },

  // CALENDAR TOOLS
  {
    name: "get_calendar_events",
    description: "Lấy sự kiện lịch trong khoảng thời gian xác định (ISO 8601 strings).",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        timeMin: { type: SchemaType.STRING, description: "Thời gian bắt đầu (ISO string)" },
        timeMax: { type: SchemaType.STRING, description: "Thời gian kết thúc (ISO string)" },
        maxResults: { type: SchemaType.NUMBER, description: "Số sự kiện tối đa" }
      },
      required: ["timeMin", "timeMax"]
    }
  },
  {
    name: "find_free_slots",
    description: "Tìm khoảng thời gian trống trong lịch (ISO 8601 strings).",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        timeMin: { type: SchemaType.STRING, description: "Thời gian bắt đầu (ISO string)" },
        timeMax: { type: SchemaType.STRING, description: "Thời gian kết thúc (ISO string)" }
      },
      required: ["timeMin", "timeMax"]
    }
  },
  {
    name: "create_calendar_event",
    description: "Tạo sự kiện mới trên Google Calendar.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        summary: { type: SchemaType.STRING, description: "Tiêu đề sự kiện" },
        description: { type: SchemaType.STRING, description: "Mô tả sự kiện" },
        startTime: { type: SchemaType.STRING, description: "Thời gian bắt đầu (ISO string)" },
        endTime: { type: SchemaType.STRING, description: "Thời gian kết thúc (ISO string)" },
        attendees: { 
          type: SchemaType.ARRAY, 
          items: { type: SchemaType.STRING },
          description: "Danh sách email người tham dự" 
        }
      },
      required: ["summary", "startTime", "endTime"]
    }
  },
  {
    name: "update_calendar_event",
    description: "Cập nhật thông tin sự kiện hiện có trên Google Calendar.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        eventId: { type: SchemaType.STRING, description: "ID của sự kiện cần cập nhật" },
        summary: { type: SchemaType.STRING, description: "Tiêu đề mới" },
        description: { type: SchemaType.STRING, description: "Mô tả mới" },
        startTime: { type: SchemaType.STRING, description: "Thời gian bắt đầu mới (ISO string)" },
        endTime: { type: SchemaType.STRING, description: "Thời gian kết thúc mới (ISO string)" }
      },
      required: ["eventId"]
    }
  },

  // SHEETS TOOLS
  {
    name: "read_sheet",
    description: "Đọc dữ liệu từ Google Spreadsheet.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        spreadsheetId: { type: SchemaType.STRING, description: "ID của spreadsheet (lấy từ URL)" },
        range: { type: SchemaType.STRING, description: "Phạm vi cần đọc (VD: 'Sheet1!A1:D10')" }
      },
      required: ["spreadsheetId", "range"]
    }
  },
  {
    name: "append_sheet_row",
    description: "Thêm dòng mới vào cuối bảng tính (append data).",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        spreadsheetId: { type: SchemaType.STRING, description: "ID của spreadsheet (lấy từ URL)" },
        range: { type: SchemaType.STRING, description: "Phạm vi tính toán (VD: 'Sheet1!A1')" },
        // Array of arrays is a bit tricky in Gemini schema, but we can type it as an array of any
        values: { 
          type: SchemaType.ARRAY,
          items: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.STRING }
          },
          description: "Mảng 2D chứa dữ liệu" 
        }
      },
      required: ["spreadsheetId", "range", "values"]
    }
  },

  // DRIVE/DOCS TOOLS
  {
    name: "search_drive_files",
    description: "Tìm kiếm file trên Google Drive theo tên hoặc loại.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        query: { type: SchemaType.STRING, description: "Từ khóa tìm kiếm (VD: 'name contains \"Báo cáo\"')" },
        maxResults: { type: SchemaType.NUMBER, description: "Số lượng tối đa" }
      },
      required: ["query"]
    }
  },
  {
    name: "read_doc_content",
    description: "Đọc nội dung văn bản từ Google Docs.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        documentId: { type: SchemaType.STRING, description: "ID của tài liệu Docs (lấy từ URL)" }
      },
      required: ["documentId"]
    }
  }
];

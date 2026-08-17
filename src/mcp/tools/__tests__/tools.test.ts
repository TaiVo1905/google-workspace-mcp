import { describe, it, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import { McpServer } from "@modelcontextprotocol/server";

// ---------------------------------------------------------------------------
// Helpers – we intercept McpServer.prototype.registerTool to capture tool
// registrations without needing a live Google OAuth client.
// ---------------------------------------------------------------------------

interface RegisteredToolInfo {
  name: string;
  config: {
    description?: string;
    annotations?: {
      readOnlyHint?: boolean;
      destructiveHint?: boolean;
      idempotentHint?: boolean;
      openWorldHint?: boolean;
    };
    [key: string]: unknown;
  };
  handler: (...args: any[]) => any;
}

/**
 * Monkey-patches McpServer so that `registerTool` simply records the
 * registration instead of wiring up real transport handlers.
 */
function captureRegistrations(): RegisteredToolInfo[] {
  const tools: RegisteredToolInfo[] = [];

  const origRegister = McpServer.prototype.registerTool;
  McpServer.prototype.registerTool = function (name: string, config: any, cb: any) {
    tools.push({ name, config, handler: cb });
    // Return a minimal RegisteredTool-like object so callers don't blow up
    return { remove: () => {}, update: () => {}, disable: () => {}, enable: () => {} } as any;
  };

  return tools;
}

// ---------------------------------------------------------------------------
// Build a fake OAuth2Client-shaped object accepted by the register* functions.
// ---------------------------------------------------------------------------
function fakeAuthClient(): any {
  return {
    credentials: {},
    getAccessToken: () => Promise.resolve({ token: "fake" }),
  };
}

// ---------------------------------------------------------------------------
// Dynamically import all register functions AFTER patching registerTool.
// We use a fresh McpServer instance for each suite.
// ---------------------------------------------------------------------------

const EXPECTED_TOOLS = [
  // Calendar
  "get_calendar_events",
  "find_free_slots",
  "create_calendar_event",
  "update_calendar_event",
  // Gmail
  "get_unread_emails",
  "search_emails",
  "get_email_detail",
  "draft_email",
  "send_email",
  // Sheets
  "read_sheet",
  "append_sheet_row",
  // Drive / Docs
  "search_drive_files",
  "read_doc_content",
] as const;

const ANNOTATION_KEYS = [
  "readOnlyHint",
  "destructiveHint",
  "idempotentHint",
  "openWorldHint",
] as const;

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("MCP Tool registrations", () => {
  let tools: RegisteredToolInfo[];

  beforeEach(async () => {
    tools = captureRegistrations();

    const server = new McpServer({ name: "test", version: "0.0.0" });
    const auth = fakeAuthClient();

    // Import the register functions – they call server.registerTool internally
    const { registerCalendarTools } = await import("../calendar.js");
    const { registerGmailTools } = await import("../gmail.js");
    const { registerSheetsTools } = await import("../sheets.js");
    const { registerDriveDocsTools } = await import("../drive-docs.js");

    registerCalendarTools(server, auth);
    registerGmailTools(server, auth);
    registerSheetsTools(server, auth);
    registerDriveDocsTools(server, auth);
  });

  // ---- Registration count ----
  it("should register exactly 13 tools", () => {
    assert.equal(tools.length, EXPECTED_TOOLS.length, `Expected ${EXPECTED_TOOLS.length} tools but got ${tools.length}`);
  });

  // ---- Every expected name is present ----
  it("should register all expected tool names", () => {
    const registered = new Set(tools.map((t) => t.name));
    for (const name of EXPECTED_TOOLS) {
      assert.ok(registered.has(name), `Tool "${name}" was not registered`);
    }
  });

  // ---- Annotations completeness ----
  describe("annotations", () => {
    for (const toolName of EXPECTED_TOOLS) {
      it(`${toolName} has all four annotation hints set to booleans`, () => {
        const tool = tools.find((t) => t.name === toolName);
        assert.ok(tool, `Tool "${toolName}" not found`);
        assert.ok(tool.config.annotations, `Tool "${toolName}" has no annotations`);

        for (const key of ANNOTATION_KEYS) {
          const value: boolean | undefined = tool.config.annotations[key];
          assert.equal(
            typeof value,
            "boolean",
            `Tool "${toolName}" annotation "${key}" should be a boolean but got ${typeof value} (${value})`,
          );
        }
      });
    }
  });

  // ---- Semantic correctness of specific annotations ----
  describe("annotation semantics", () => {
    const READ_ONLY_TOOLS = [
      "get_calendar_events",
      "find_free_slots",
      "get_unread_emails",
      "search_emails",
      "get_email_detail",
      "read_sheet",
      "search_drive_files",
      "read_doc_content",
    ];

    for (const name of READ_ONLY_TOOLS) {
      it(`${name} is marked readOnlyHint=true`, () => {
        const tool = tools.find((t) => t.name === name);
        assert.ok(tool);
        assert.equal(tool.config.annotations?.readOnlyHint, true);
      });
    }

    it("send_email is marked destructiveHint=true", () => {
      const tool = tools.find((t) => t.name === "send_email");
      assert.ok(tool);
      assert.equal(tool.config.annotations?.destructiveHint, true);
    });

    it("send_email is marked openWorldHint=true", () => {
      const tool = tools.find((t) => t.name === "send_email");
      assert.ok(tool);
      assert.equal(tool.config.annotations?.openWorldHint, true);
    });

    const WRITE_TOOLS = [
      "create_calendar_event",
      "update_calendar_event",
      "draft_email",
      "send_email",
      "append_sheet_row",
    ];

    for (const name of WRITE_TOOLS) {
      it(`${name} is NOT marked readOnlyHint`, () => {
        const tool = tools.find((t) => t.name === name);
        assert.ok(tool);
        assert.equal(tool.config.annotations?.readOnlyHint, false);
      });
    }
  });

  // ---- Error handling: handlers return isError on failure ----
  describe("error handling", () => {
    for (const toolName of EXPECTED_TOOLS) {
      it(`${toolName} handler returns isError:true on failure`, async () => {
        const tool = tools.find((t) => t.name === toolName);
        assert.ok(tool, `Tool "${toolName}" not found`);

        // Call the handler with dummy args – the underlying Google API calls
        // will throw because the auth client is fake. The try/catch in the
        // handler should convert this to a structured { isError: true } response.
        try {
          const result = await tool.handler({
            // provide minimal dummy args that satisfy destructuring
            timeMin: "x",
            timeMax: "x",
            maxResults: 1,
            summary: "x",
            startTime: "x",
            endTime: "x",
            eventId: "x",
            query: "x",
            id: "x",
            to: "x",
            subject: "x",
            body: "x",
            spreadsheetId: "x",
            range: "x",
            values: [["x"]],
            documentId: "x",
          });

          // The handler should have returned a structured error
          assert.ok(result, `Handler for "${toolName}" returned nothing`);
          assert.equal(result.isError, true, `Handler for "${toolName}" should set isError=true on failure`);
          assert.ok(
            result.content?.[0]?.text?.startsWith("Error:"),
            `Handler for "${toolName}" error text should start with "Error:"`,
          );
        } catch (e) {
          // If the handler throws instead of catching, the test fails
          assert.fail(`Handler for "${toolName}" threw instead of returning isError: ${e}`);
        }
      });
    }
  });
});

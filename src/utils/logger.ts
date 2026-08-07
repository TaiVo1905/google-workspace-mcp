// Logger using stderr to avoid corrupting stdout JSON-RPC stream for MCP stdio transport
export const logger = {
  info: (...args: any[]) => console.error(`[INFO]`, ...args),
  error: (...args: any[]) => console.error(`[ERROR]`, ...args),
  warn: (...args: any[]) => console.error(`[WARN]`, ...args),
  debug: (...args: any[]) => console.error(`[DEBUG]`, ...args),
};

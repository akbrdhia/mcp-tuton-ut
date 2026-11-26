import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { loadConfig } from "./config.js";
import { createServer } from "./server.js";

try {
  const config = loadConfig();
  const handle = serveStdio(() => createServer(config));
  const close = () => { void handle.close(); };

  process.once("SIGINT", close);
  process.once("SIGTERM", close);
  console.error("ut-tuton-mcp is listening on stdio");
} catch (error) {
  const message = error instanceof Error ? error.message : "Unknown configuration error";
  console.error(`ut-tuton-mcp: ${message}`);
  process.exitCode = 1;
}

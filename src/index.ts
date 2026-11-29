#!/usr/bin/env node
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { runConfigure, listClients } from "./auth/configure.js";
import { runLogin } from "./auth/command.js";
import { loadConfig } from "./config.js";
import { ToolFailure } from "./mcp/errors.js";
import { createServer } from "./server.js";

function printHelp(): void {
  console.log("UT Tutorial MCP\n\nCommands:\n  login      Log in with a UT email or Moodle username and save the token\n  configure  Register the server with MCP clients\n  init       Alias for login\n\nRun without a command to start the MCP server over stdio.");
}

async function runServer(): Promise<void> {
  const config = loadConfig();
  const handle = serveStdio(() => createServer(config));
  const close = () => { void handle.close(); };

  process.once("SIGINT", close);
  process.once("SIGTERM", close);
  console.error("ut-tuton-mcp is listening on stdio");
}

async function main(): Promise<void> {
  const command = process.argv[2];
  if (command === undefined) return runServer();
  if (command === "login" || command === "init") return runLogin();
  if (command === "configure") {
    if (process.argv.includes("--list")) return listClients();
    return runConfigure();
  }
  if (command === "--help" || command === "-h" || command === "help") return printHelp();
  throw new ToolFailure("INVALID_ARGUMENT", `Unknown command: ${command}. Run with --help for usage.`);
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(`ut-tuton-mcp: ${message}`);
  process.exitCode = 1;
});

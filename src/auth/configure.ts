import { fileURLToPath } from "node:url";
import { ToolFailure } from "../mcp/errors.js";
import { detectClients, registerClient, type DetectedClient } from "./clients.js";
import { promptConfirm, promptText } from "./prompts.js";

function printClientList(clients: DetectedClient[]): void {
  console.log("Supported MCP clients:\n");
  clients.forEach((client, index) => {
    const status = client.detected ? "detected" : "not detected";
    console.log(`  ${index + 1}) ${client.label} [${status}]`);
    console.log(`     Config: ${client.configPath}`);
  });
}

function parseSelection(input: string, clients: DetectedClient[]): DetectedClient[] {
  const value = input.trim().toLowerCase();
  if (value === "a" || value === "all") return clients;
  const indexes = value.split(",").map((part) => Number(part.trim()));
  if (indexes.length === 0 || indexes.some((index) => !Number.isInteger(index) || index < 1 || index > clients.length)) {
    throw new ToolFailure("INVALID_ARGUMENT", "Select client numbers separated by commas, or enter A for all.");
  }
  return [...new Set(indexes)].map((index) => clients[index - 1]!);
}

export async function runConfigure(serverPath = fileURLToPath(new URL("../index.js", import.meta.url))): Promise<void> {
  const clients = detectClients();
  printClientList(clients);
  console.log("\n  S) Install server only");
  console.log("  C) Cancel");

  const selection = await promptText("Select clients (for example 1,2; A=all; S=server only; C=cancel): ");
  if (selection.trim().toLowerCase() === "c") {
    console.log("Configuration cancelled. No MCP client files were changed.");
    return;
  }
  if (selection.trim().toLowerCase() === "s") {
    console.log("Server only selected. No MCP client files were changed.");
    console.log("Run `ut-tuton-mcp configure` later to register a client.");
    return;
  }

  const selected = parseSelection(selection, clients);
  console.log("\nPlanned changes:");
  for (const client of selected) {
    console.log(`  ${client.label}: ${client.configPath} (${client.method})`);
  }
  console.log(`  Server: ${serverPath}`);
  console.log("  Existing configuration files will be backed up.");

  if (!await promptConfirm("Apply these changes?")) {
    console.log("Configuration cancelled. No MCP client files were changed.");
    return;
  }

  for (const client of selected) {
    const backup = registerClient(client, serverPath);
    console.log(`Configured ${client.label}.`);
    if (backup) console.log(`Backup: ${backup}`);
  }

  console.log("\nVerification:");
  for (const client of selected) {
    switch (client.id) {
      case "oh-my-pi":
        console.log("  oh-my-pi: /mcp reload, then /mcp test ut-tuton");
        break;
      case "opencode":
        console.log("  OpenCode: opencode mcp list");
        break;
      case "pi":
        console.log("  Pi: pi mcp list");
        break;
      case "claude-code":
        console.log("  Claude Code: claude mcp get ut-tuton");
        break;
      default:
        console.log(`  ${client.label}: restart the client and check its MCP server list`);
    }
  }
}

export function listClients(): void {
  printClientList(detectClients());
}


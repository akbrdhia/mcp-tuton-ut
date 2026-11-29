import { spawnSync } from "node:child_process";
import { accessSync, constants, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { ToolFailure } from "../mcp/errors.js";

export type ClientId = "oh-my-pi" | "opencode" | "pi" | "claude-code" | "cursor" | "vscode";

export interface ClientDefinition {
  id: ClientId;
  label: string;
  cli: string;
}

export interface DetectedClient extends ClientDefinition {
  detected: boolean;
  configPath: string;
  method: "cli" | "json";
}

export interface DetectionOptions {
  home?: string;
  env?: NodeJS.ProcessEnv;
  path?: string;
  pathExists?: (path: string) => boolean;
  commandExists?: (command: string) => boolean;
}

const definitions: ClientDefinition[] = [
  { id: "oh-my-pi", label: "oh-my-pi", cli: "omp" },
  { id: "opencode", label: "OpenCode", cli: "opencode" },
  { id: "pi", label: "Pi", cli: "pi" },
  { id: "claude-code", label: "Claude Code", cli: "claude" },
  { id: "cursor", label: "Cursor", cli: "cursor" },
  { id: "vscode", label: "VS Code Copilot", cli: "code" },
];

function defaultCommandExists(command: string, path: string | undefined): boolean {
  if (!path) return false;
  const extensions = process.platform === "win32" ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";") : [""];
  for (const directory of path.split(delimiter)) {
    for (const extension of extensions) {
      try {
        accessSync(join(directory, `${command}${extension}`), constants.X_OK);
        return true;
      } catch {
        continue;
      }
    }
  }
  return false;
}

const delimiter = process.platform === "win32" ? ";" : ":";

function configPath(id: ClientId, options: Required<Pick<DetectionOptions, "home" | "env" | "pathExists">>): string {
  const { home, env } = options;
  const exists = options.pathExists ?? existsSync;

  switch (id) {
    case "oh-my-pi": {
      const root = env.PI_CONFIG_DIR ?? join(home, ".omp");
      const profile = env.OMP_PROFILE ?? env.PI_PROFILE;
      if (profile) return join(root, "profiles", profile, "agent", "mcp.json");
      if (env.PI_CODING_AGENT_DIR) return join(env.PI_CODING_AGENT_DIR, "mcp.json");
      return join(root, "agent", "mcp.json");
    }
    case "opencode": {
      const directory = join(env.XDG_CONFIG_HOME ?? join(home, ".config"), "opencode");
      const json = join(directory, "opencode.json");
      const jsonc = join(directory, "opencode.jsonc");
      if (exists(json)) return json;
      if (exists(jsonc)) return jsonc;
      return jsonc;
    }
    case "pi":
      return join(env.PI_CODING_AGENT_DIR ?? join(home, ".pi", "agent"), "mcp.json");
    case "claude-code":
      return join(home, ".claude.json");
    case "cursor":
      return join(home, ".cursor", "mcp.json");
    case "vscode":
      return join(env.COPILOT_HOME ?? join(home, ".copilot"), "mcp-config.json");
  }
}

export function detectClients(options: DetectionOptions = {}): DetectedClient[] {
  const resolved = {
    home: options.home ?? homedir(),
    env: options.env ?? process.env,
    path: options.path ?? process.env.PATH,
    pathExists: options.pathExists ?? existsSync,
    commandExists: options.commandExists ?? ((command: string) => defaultCommandExists(command, options.path ?? process.env.PATH)),
  };

  return definitions.map((definition) => {
    const path = configPath(definition.id, resolved);
    const cliFound = resolved.commandExists(definition.cli);
    const configFound = resolved.pathExists(dirname(path)) || resolved.pathExists(path);
    const method = cliFound && (definition.id === "opencode" || definition.id === "pi" || definition.id === "claude-code") ? "cli" : "json";
    return { ...definition, detected: cliFound || configFound, configPath: path, method };
  });
}

function readJsonObject(path: string): Record<string, unknown> {
  if (!existsSync(path)) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new ToolFailure("INVALID_ARGUMENT", `Existing configuration is not valid JSON: ${path}`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new ToolFailure("INVALID_ARGUMENT", `Existing configuration must be a JSON object: ${path}`);
  }
  return parsed as Record<string, unknown>;
}

export function backupConfig(path: string): string | null {
  if (!existsSync(path)) return null;
  const backup = `${path}.bak-${Date.now()}`;
  copyFileSync(path, backup);
  return backup;
}

export function writeJsonServerConfig(path: string, entry: Record<string, unknown>): void {
  const root = readJsonObject(path);
  const existingServers = root.mcpServers;
  if (existingServers !== undefined && (typeof existingServers !== "object" || existingServers === null || Array.isArray(existingServers))) {
    throw new ToolFailure("INVALID_ARGUMENT", `Existing mcpServers must be a JSON object: ${path}`);
  }

  const output = {
    ...root,
    mcpServers: {
      ...(existingServers as Record<string, unknown> | undefined),
      "ut-tuton": entry,
    },
  };
  const temporary = `${path}.tmp-${process.pid}`;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(temporary, `${JSON.stringify(output, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  renameSync(temporary, path);
}

function runCli(client: DetectedClient, serverPath: string): void {
  const node = process.execPath;
  let args: string[];
  switch (client.id) {
    case "opencode":
      args = ["mcp", "add", "ut-tuton", "--global", "--", node, serverPath];
      break;
    case "pi":
      args = ["mcp", "add", "ut-tuton", "--", node, serverPath];
      break;
    case "claude-code":
      args = ["mcp", "add", "--transport", "stdio", "--scope", "user", "ut-tuton", "--", node, serverPath];
      break;
    default:
      throw new ToolFailure("INVALID_ARGUMENT", `${client.label} does not have a supported registration CLI.`);
  }

  const result = spawnSync(client.cli, args, { stdio: "inherit" });
  if (result.error || result.status !== 0) {
    throw new ToolFailure("UPSTREAM_UNAVAILABLE", `${client.label} registration failed. No fallback configuration was written.`);
  }
}

export function registerClient(client: DetectedClient, serverPath: string): string | null {
  const resolvedServerPath = resolve(serverPath);
  if (client.id === "opencode" && client.method === "json") {
    throw new ToolFailure("FUNCTION_UNAVAILABLE", "OpenCode CLI is required for safe JSONC configuration. Install OpenCode or choose server only.");
  }

  const backup = backupConfig(client.configPath);
  if (client.method === "cli") {
    runCli(client, resolvedServerPath);
    return backup;
  }

  writeJsonServerConfig(client.configPath, {
    type: "stdio",
    command: process.execPath,
    args: [resolvedServerPath],
    cwd: homedir(),
  });
  return backup;
}


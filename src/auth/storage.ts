import { randomUUID } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { ToolFailure } from "../mcp/errors.js";

export interface StoredMoodleConfig {
  moodleUrl: string;
  token: string;
}

const storedConfigSchema = z.object({
  moodleUrl: z.url(),
  token: z.string().min(1),
}).strict();

function resolveConfigHome(explicitDirectory?: string): string {
  if (explicitDirectory) return explicitDirectory;
  if (process.env.XDG_CONFIG_HOME) return process.env.XDG_CONFIG_HOME;
  if (process.platform === "win32" && process.env.APPDATA) return process.env.APPDATA;
  return join(homedir(), process.platform === "darwin" ? "Library/Application Support" : ".config");
}

export function getConfigPath(configHome?: string): string {
  return join(resolveConfigHome(configHome), "ut-tuton-mcp", "config.json");
}

export function readStoredConfig(configHome?: string): StoredMoodleConfig | null {
  const path = getConfigPath(configHome);

  try {
    return storedConfigSchema.parse(JSON.parse(readFileSync(path, "utf8")));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw new ToolFailure("INTERNAL_ERROR", "Stored UT MCP configuration is invalid. Run `ut-tuton-mcp login` again.");
  }
}

export function writeStoredConfig(config: StoredMoodleConfig, configHome?: string): string {
  const path = getConfigPath(configHome);
  const directory = join(path, "..");
  const temporaryPath = join(directory, `.config-${randomUUID()}.tmp`);
  const validated = storedConfigSchema.parse(config);

  try {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    chmodSync(directory, 0o700);
    writeFileSync(temporaryPath, `${JSON.stringify(validated, null, 2)}\n`, { encoding: "utf8", flag: "wx", mode: 0o600 });
    renameSync(temporaryPath, path);
    chmodSync(path, 0o600);
    return path;
  } catch (error) {
    rmSync(temporaryPath, { force: true });
    if (error instanceof ToolFailure) throw error;
    throw new ToolFailure("INTERNAL_ERROR", "The Moodle token could not be saved to the user configuration directory.");
  }
}

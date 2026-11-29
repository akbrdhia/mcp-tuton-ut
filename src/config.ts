import { readStoredConfig } from "./auth/storage.js";
import { z } from "zod";

const environmentSchema = z.object({
  UT_MOODLE_URL: z.url().optional(),
  UT_MOODLE_TOKEN: z.string().optional(),
  UT_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(15_000),
});

export interface AppConfig {
  baseUrl: string;
  token: string;
  timeoutMs: number;
}

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = environmentSchema.safeParse(environment);

  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".")).filter(Boolean);
    const suffix = fields.length > 0 ? `: ${fields.join(", ")}` : "";
    throw new Error(`Invalid MCP configuration${suffix}`);
  }

  const environmentToken = parsed.data.UT_MOODLE_TOKEN?.trim();
  const storedConfig = environmentToken ? null : readStoredConfig();
  const token = environmentToken || storedConfig?.token;
  if (!token) {
    throw new Error("UT_MOODLE_TOKEN is not configured. Run `ut-tuton-mcp login` first.");
  }

  const configuredUrl = parsed.data.UT_MOODLE_URL ?? storedConfig?.moodleUrl ?? "https://elearning.ut.ac.id";
  const baseUrl = new URL(configuredUrl);
  if (baseUrl.protocol !== "https:") {
    throw new Error("UT_MOODLE_URL must use HTTPS");
  }

  return {
    baseUrl: baseUrl.toString().replace(/\/$/, ""),
    token,
    timeoutMs: parsed.data.UT_REQUEST_TIMEOUT_MS,
  };
}

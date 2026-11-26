import { z } from "zod";

const environmentSchema = z.object({
  UT_MOODLE_URL: z.url().default("https://elearning.ut.ac.id"),
  UT_MOODLE_TOKEN: z.string().min(1, "UT_MOODLE_TOKEN is required"),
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

  const baseUrl = new URL(parsed.data.UT_MOODLE_URL);
  if (baseUrl.protocol !== "https:") {
    throw new Error("UT_MOODLE_URL must use HTTPS");
  }

  return {
    baseUrl: baseUrl.toString().replace(/\/$/, ""),
    token: parsed.data.UT_MOODLE_TOKEN,
    timeoutMs: parsed.data.UT_REQUEST_TIMEOUT_MS,
  };
}

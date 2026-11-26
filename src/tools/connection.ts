import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { toolError, toolSuccess } from "../mcp/errors.js";
import type { MoodleApi } from "../moodle/client.js";

export function registerConnectionTools(server: McpServer, client: MoodleApi): void {
  server.registerTool(
    "ut_get_connection_status",
    {
      title: "Get UT connection status",
      description: "Verify the configured Moodle token and return public site metadata.",
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      outputSchema: z.object({
        ok: z.literal(true),
        data: z.object({
          connected: z.literal(true),
          siteName: z.string(),
          siteUrl: z.string().url(),
          release: z.string(),
          version: z.string(),
        }),
        warnings: z.array(z.string()),
      }),
    },
    async () => {
      try {
        const site = await client.getSiteInfo();
        return toolSuccess({
          connected: true as const,
          siteName: site.sitename,
          siteUrl: site.siteurl,
          release: site.release,
          version: site.version,
        });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

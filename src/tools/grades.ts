import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { ToolFailure, toolError, toolSuccess } from "../mcp/errors.js";
import { decodeCursor, encodeCursor } from "../mcp/pagination.js";
import { cursorSchema, idSchema, limitSchema } from "../mcp/schemas.js";
import { htmlToText } from "../mcp/text.js";
import type { MoodleApi } from "../moodle/client.js";
import { warningMessages } from "../moodle/types.js";

export function registerGradeTools(server: McpServer, client: MoodleApi): void {
  server.registerTool(
    "ut_get_grade_items",
    {
      title: "Get UT grade items",
      description: "Read gradebook items and feedback for one course without exposing user identity fields.",
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      inputSchema: z.object({ courseId: idSchema, includeUngraded: z.boolean().default(true), limit: limitSchema, cursor: cursorSchema }),
      outputSchema: z.object({
        ok: z.literal(true),
        data: z.object({
          courseId: z.number().int().positive(),
          gradeItems: z.array(z.object({
            gradeItemId: z.number().int().positive(),
            name: z.string(),
            type: z.string(),
            rawGrade: z.number().nullable(),
            gradeDisplay: z.string().nullable(),
            feedbackText: z.string(),
          })),
          nextCursor: z.string().nullable(),
        }),
        warnings: z.array(z.string()),
      }),
    },
    async ({ courseId, includeUngraded, limit, cursor }) => {
      try {
        const offset = decodeCursor(cursor);
        const response = await client.getGradeItems(courseId);
        const table = response.usergrades.find((candidate) => candidate.courseid === courseId);
        if (!table) {
          throw new ToolFailure("NOT_FOUND", `No gradebook was found for course ${courseId}.`);
        }

        const items = table.gradeitems.filter((item) => includeUngraded || item.rawgrade !== null && item.rawgrade !== undefined || Boolean(item.gradeformatted));
        const page = items.slice(offset, offset + limit);
        const nextCursor = offset + page.length < items.length ? encodeCursor(offset + page.length) : null;
        return toolSuccess({
          courseId,
          gradeItems: page.map((item) => ({
            gradeItemId: item.id,
            name: item.itemname,
            type: item.itemtype,
            rawGrade: item.rawgrade ?? null,
            gradeDisplay: item.gradeformatted ?? (item.rawgrade === null || item.rawgrade === undefined ? null : String(item.rawgrade)),
            feedbackText: htmlToText(item.feedback),
          })),
          nextCursor,
        }, warningMessages(response.warnings));
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

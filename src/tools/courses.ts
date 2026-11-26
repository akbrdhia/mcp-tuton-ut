import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { toolError, toolSuccess } from "../mcp/errors.js";
import { decodeCursor, encodeCursor } from "../mcp/pagination.js";
import { cursorSchema, idSchema, limitSchema } from "../mcp/schemas.js";
import { htmlToText } from "../mcp/text.js";
import type { MoodleApi } from "../moodle/client.js";
import { warningMessages, type MoodleAssignmentCourse, type MoodleModule } from "../moodle/types.js";

export interface CourseToolContext {
  client: MoodleApi;
  baseUrl: string;
}

const courseSchema = z.object({
  courseId: z.number().int().positive(),
  shortName: z.string().nullable(),
  fullName: z.string(),
  url: z.string().url(),
});

function uniqueCourses(courses: MoodleAssignmentCourse[]) {
  const byId = new Map<number, MoodleAssignmentCourse>();
  for (const course of courses) byId.set(course.id, course);
  return [...byId.values()].sort((left, right) => left.id - right.id);
}

function moduleOutput(module: MoodleModule) {
  return {
    courseModuleId: module.id,
    instanceId: module.instance,
    type: module.modname,
    name: module.name,
    description: htmlToText(module.description),
    url: module.url ?? null,
  };
}

export function registerCourseTools(server: McpServer, context: CourseToolContext): void {
  server.registerTool(
    "ut_list_courses",
    {
      title: "List UT courses",
      description: "List courses visible through the current account's assignment enrollments.",
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      inputSchema: z.object({ limit: limitSchema, cursor: cursorSchema }),
      outputSchema: z.object({
        ok: z.literal(true),
        data: z.object({ courses: z.array(courseSchema), nextCursor: z.string().nullable() }),
        warnings: z.array(z.string()),
      }),
    },
    async ({ limit, cursor }) => {
      try {
        const offset = decodeCursor(cursor);
        const response = await context.client.getAssignments();
        const allCourses = uniqueCourses(response.courses);
        const page = allCourses.slice(offset, offset + limit);
        const nextCursor = offset + page.length < allCourses.length ? encodeCursor(offset + page.length) : null;
        return toolSuccess({
          courses: page.map((course) => ({
            courseId: course.id,
            shortName: course.shortname ?? null,
            fullName: course.fullname,
            url: `${context.baseUrl}/course/view.php?id=${course.id}`,
          })),
          nextCursor,
        }, warningMessages(response.warnings));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "ut_get_course_contents",
    {
      title: "Get UT course contents",
      description: "Return sections and visible learning modules for one Moodle course.",
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      inputSchema: z.object({ courseId: idSchema }),
      outputSchema: z.object({
        ok: z.literal(true),
        data: z.object({
          courseId: z.number().int().positive(),
          sections: z.array(z.object({
            sectionId: z.number().int(),
            name: z.string(),
            summary: z.string(),
            modules: z.array(z.object({
              courseModuleId: z.number().int().positive(),
              instanceId: z.number().int().positive(),
              type: z.string(),
              name: z.string(),
              description: z.string(),
              url: z.string().nullable(),
            })),
          })),
        }),
        warnings: z.array(z.string()),
      }),
    },
    async ({ courseId }) => {
      try {
        const sections = await context.client.getCourseContents(courseId);
        return toolSuccess({
          courseId,
          sections: sections.map((section) => ({
            sectionId: section.id,
            name: section.name,
            summary: htmlToText(section.summary),
            modules: (section.modules ?? [])
              .filter((module) => module.uservisible !== false)
              .map(moduleOutput),
          })),
        });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

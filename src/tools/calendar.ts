import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { toolError, toolSuccess } from "../mcp/errors.js";
import { courseIdsSchema, daysSchema } from "../mcp/schemas.js";
import { htmlToText, toIsoTimestamp } from "../mcp/text.js";
import type { MoodleApi } from "../moodle/client.js";
import { warningMessages } from "../moodle/types.js";

export function registerCalendarTools(server: McpServer, context: { client: MoodleApi; baseUrl: string }): void {
  server.registerTool(
    "ut_get_calendar_events",
    {
      title: "Get UT calendar events",
      description: "List upcoming Moodle calendar events within a bounded time window.",
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      inputSchema: z.object({ days: daysSchema, courseIds: courseIdsSchema }),
      outputSchema: z.object({
        ok: z.literal(true),
        data: z.object({
          events: z.array(z.object({
            eventId: z.number().int().positive(),
            name: z.string(),
            description: z.string(),
            startsAt: z.string().datetime(),
            endsAt: z.string().datetime().nullable(),
            courseId: z.number().int().positive().nullable(),
            moduleName: z.string().nullable(),
            url: z.string().nullable(),
          })),
        }),
        warnings: z.array(z.string()),
      }),
    },
    async ({ days, courseIds }) => {
      try {
        const response = await context.client.getUpcomingCalendar();
        const now = Math.floor(Date.now() / 1_000);
        const horizon = now + days * 86_400;
        const allowedCourses = courseIds === undefined ? null : new Set(courseIds);
        const events = response.events
          .filter((event) => event.timestart !== undefined && event.timestart >= now && event.timestart <= horizon)
          .filter((event) => allowedCourses === null || event.courseid === undefined || allowedCourses.has(event.courseid))
          .sort((left, right) => (left.timestart ?? 0) - (right.timestart ?? 0))
          .slice(0, 50);

        return toolSuccess({
          events: events.map((event) => ({
            eventId: event.id,
            name: event.name,
            description: htmlToText(event.description),
            startsAt: toIsoTimestamp(event.timestart) ?? new Date(0).toISOString(),
            endsAt: toIsoTimestamp(event.timeduration && event.timestart ? event.timestart + event.timeduration : undefined),
            courseId: event.courseid ?? null,
            moduleName: event.modulename ?? null,
            url: event.url ?? null,
          })),
        }, warningMessages(response.warnings));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "ut_get_upcoming_deadlines",
    {
      title: "Get UT upcoming deadlines",
      description: "Combine assignment due dates and calendar events into one chronological deadline list.",
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      inputSchema: z.object({ days: daysSchema, courseIds: courseIdsSchema }),
      outputSchema: z.object({
        ok: z.literal(true),
        data: z.object({
          deadlines: z.array(z.object({
            kind: z.enum(["assignment", "calendar"]),
            sourceId: z.number().int().positive(),
            courseId: z.number().int().positive().nullable(),
            title: z.string(),
            dueAt: z.string().datetime(),
            url: z.string().nullable(),
          })),
        }),
        warnings: z.array(z.string()),
      }),
    },
    async ({ days, courseIds }) => {
      try {
        const now = Math.floor(Date.now() / 1_000);
        const horizon = now + days * 86_400;
        const allowedCourses = courseIds === undefined ? null : new Set(courseIds);
        const assignments = await context.client.getAssignments(courseIds);
        const calendar = await context.client.getUpcomingCalendar();
        const assignmentDeadlines = assignments.courses.flatMap((course) =>
          (course.assignments ?? [])
            .filter((assignment) => assignment.duedate > 0 && assignment.duedate >= now && assignment.duedate <= horizon)
            .filter(() => allowedCourses === null || allowedCourses.has(course.id))
            .map((assignment) => ({
              kind: "assignment" as const,
              sourceId: assignment.id,
              courseId: course.id,
              title: `${course.fullname}: ${assignment.name}`,
              dueAt: toIsoTimestamp(assignment.duedate) ?? new Date(0).toISOString(),
              url: `${context.baseUrl}/mod/assign/view.php?id=${assignment.cmid}`,
            })),
        );
        const calendarDeadlines = calendar.events
          .filter((event) => event.timestart !== undefined && event.timestart >= now && event.timestart <= horizon)
          .filter((event) => allowedCourses === null || event.courseid === undefined || allowedCourses.has(event.courseid))
          .map((event) => ({
            kind: "calendar" as const,
            sourceId: event.id,
            courseId: event.courseid ?? null,
            title: event.name,
            dueAt: toIsoTimestamp(event.timestart) ?? new Date(0).toISOString(),
            url: event.url ?? null,
          }));

        return toolSuccess({
          deadlines: [...assignmentDeadlines, ...calendarDeadlines]
            .sort((left, right) => Date.parse(left.dueAt) - Date.parse(right.dueAt))
            .slice(0, 50),
        }, [...warningMessages(assignments.warnings), ...warningMessages(calendar.warnings)]);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

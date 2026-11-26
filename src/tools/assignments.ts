import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { ToolFailure, toolError, toolSuccess } from "../mcp/errors.js";
import { decodeCursor, encodeCursor } from "../mcp/pagination.js";
import { cursorSchema, idSchema, limitSchema } from "../mcp/schemas.js";
import { htmlToText, toIsoTimestamp } from "../mcp/text.js";
import type { MoodleApi } from "../moodle/client.js";
import { warningMessages, type MoodleAssignment, type MoodleAssignmentCourse } from "../moodle/types.js";

export interface AssignmentToolContext {
  client: MoodleApi;
  baseUrl: string;
}

interface AssignmentRow {
  assignment: MoodleAssignment;
  courseId: number;
  courseName: string;
}

function assignmentRows(courses: MoodleAssignmentCourse[]): AssignmentRow[] {
  return courses.flatMap((course) =>
    (course.assignments ?? []).map((assignment) => ({
      assignment,
      courseId: course.id,
      courseName: course.fullname,
    })),
  );
}

export function registerAssignmentTools(server: McpServer, context: AssignmentToolContext): void {
  server.registerTool(
    "ut_list_assignments",
    {
      title: "List UT assignments",
      description: "List assignments and deadlines visible to the current account.",
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      inputSchema: z.object({ courseId: idSchema.optional(), limit: limitSchema, cursor: cursorSchema }),
      outputSchema: z.object({
        ok: z.literal(true),
        data: z.object({
          assignments: z.array(z.object({
            assignmentId: z.number().int().positive(),
            courseId: z.number().int().positive(),
            courseName: z.string(),
            courseModuleId: z.number().int().positive(),
            name: z.string(),
            opensAt: z.string().datetime().nullable(),
            dueAt: z.string().datetime().nullable(),
            cutoffAt: z.string().datetime().nullable(),
            url: z.string(),
          })),
          nextCursor: z.string().nullable(),
        }),
        warnings: z.array(z.string()),
      }),
    },
    async ({ courseId, limit, cursor }) => {
      try {
        const offset = decodeCursor(cursor);
        const response = await context.client.getAssignments(courseId === undefined ? undefined : [courseId]);
        const rows = assignmentRows(response.courses)
          .filter((row) => courseId === undefined || row.courseId === courseId)
          .sort((left, right) => left.assignment.duedate - right.assignment.duedate || left.assignment.id - right.assignment.id);
        const page = rows.slice(offset, offset + limit);
        const nextCursor = offset + page.length < rows.length ? encodeCursor(offset + page.length) : null;
        return toolSuccess({
          assignments: page.map(({ assignment, courseId: rowCourseId, courseName }) => ({
            assignmentId: assignment.id,
            courseId: rowCourseId,
            courseName,
            courseModuleId: assignment.cmid,
            name: assignment.name,
            opensAt: toIsoTimestamp(assignment.allowsubmissionsfromdate),
            dueAt: toIsoTimestamp(assignment.duedate),
            cutoffAt: toIsoTimestamp(assignment.cutoffdate),
            url: `${context.baseUrl}/mod/assign/view.php?id=${assignment.cmid}`,
          })),
          nextCursor,
        }, warningMessages(response.warnings));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "ut_get_assignment_status",
    {
      title: "Get UT assignment status",
      description: "Read submission state, grade display, and tutor feedback for one assignment.",
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      inputSchema: z.object({ assignmentId: idSchema }),
      outputSchema: z.object({
        ok: z.literal(true),
        data: z.object({
          assignmentId: z.number().int().positive(),
          status: z.string(),
          submittedAt: z.string().datetime().nullable(),
          graded: z.boolean(),
          gradeDisplay: z.string().nullable(),
          gradedAt: z.string().datetime().nullable(),
          feedbackText: z.string(),
          dueAt: z.string().datetime().nullable(),
          cutoffAt: z.string().datetime().nullable(),
        }),
        warnings: z.array(z.string()),
      }),
    },
    async ({ assignmentId }) => {
      try {
        const response = await context.client.getSubmissionStatus(assignmentId);
        const submission = response.lastattempt?.submission;
        const rawGrade = response.feedback?.grade?.grade ?? response.lastattempt?.grade?.grade ?? null;
        const gradeDisplay = response.feedback?.gradefordisplay ?? rawGrade;
        const feedbackText = (response.feedback?.plugins ?? [])
          .flatMap((plugin) => plugin.editorfields ?? [])
          .map((field) => htmlToText(field.text))
          .filter(Boolean)
          .join("\n\n");
        const status = submission?.status ?? "not_submitted";

        if (status === "not_submitted" && submission?.id) {
          throw new ToolFailure("INVALID_UPSTREAM_RESPONSE", "Moodle returned a submission without a status.");
        }

        return toolSuccess({
          assignmentId,
          status,
          submittedAt: toIsoTimestamp(submission?.timesubmitted ?? (status === "submitted" ? submission?.timemodified : undefined)),
          graded: rawGrade !== null || Boolean(response.feedback?.gradefordisplay),
          gradeDisplay,
          gradedAt: toIsoTimestamp(response.feedback?.grade?.timemodified ?? response.lastattempt?.grade?.timemodified),
          feedbackText,
          dueAt: toIsoTimestamp(response.assignmentdata?.duedate),
          cutoffAt: toIsoTimestamp(response.assignmentdata?.cutoffdate),
        }, warningMessages(response.warnings));
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

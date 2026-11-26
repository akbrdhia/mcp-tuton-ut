import { z } from "zod";
import { describe, expect, it, vi } from "vitest";
import { ToolFailure } from "../src/mcp/errors.js";
import type { MoodleApi } from "../src/moodle/client.js";
import { fakeMoodle, withClient } from "./helpers.js";

describe("UT MCP tools", () => {
  it("advertises only read-only tools", async () => {
    await withClient(fakeMoodle(), async (client) => {
      const { tools } = await client.listTools();
      expect(tools.map((tool) => tool.name)).toEqual([
        "ut_get_connection_status",
        "ut_list_courses",
        "ut_get_course_contents",
        "ut_list_forums",
        "ut_list_discussions",
        "ut_get_forum_access",
        "ut_list_assignments",
        "ut_get_assignment_status",
        "ut_get_grade_items",
        "ut_get_calendar_events",
        "ut_get_upcoming_deadlines",
      ]);
      expect(tools.every((tool) => tool.annotations?.readOnlyHint === true)).toBe(true);
      expect(tools.some((tool) => /reply|submit|create|delete|update/.test(tool.name))).toBe(false);
    });
  });

  it("derives forums from course contents when the forum list endpoint is empty", async () => {
    const getForums = vi.fn(async () => ({ forums: [], warnings: [] }));
    await withClient(fakeMoodle({ getForums }), async (client) => {
      const result = await client.callTool({ name: "ut_list_forums", arguments: { courseId: 10 } });
      expect(result.isError).not.toBe(true);
      expect(result.structuredContent).toMatchObject({
        ok: true,
        data: {
          forums: [{ forumId: 20, courseId: 10, name: "Discussion 1", sectionName: "Session 1" }],
          nextCursor: null,
        },
      });
      expect(getForums).not.toHaveBeenCalled();
    });
  });

  it("paginates forum discussions using Moodle pages", async () => {
    const getForumDiscussions = vi.fn<MoodleApi["getForumDiscussions"]>(async () => ({
      discussions: [{ id: 30, name: "Topic 1", groupid: -1, timemodified: 1_900_000_000, numreplies: 2 }],
      warnings: [],
    }));
    await withClient(fakeMoodle({ getForumDiscussions }), async (client) => {
      const first = await client.callTool({ name: "ut_list_discussions", arguments: { forumId: 20, limit: 1 } });
      expect(first.structuredContent).toMatchObject({ ok: true, data: { nextCursor: expect.any(String) } });
      const cursor = z.object({ data: z.object({ nextCursor: z.string() }) }).parse(first.structuredContent).data.nextCursor;

      await client.callTool({ name: "ut_list_discussions", arguments: { forumId: 20, limit: 1, cursor } });
      expect(getForumDiscussions).toHaveBeenLastCalledWith(20, 1, 1);
    });
  });

  it("maps assignment state, grade display, and feedback", async () => {
    await withClient(fakeMoodle(), async (client) => {
      const result = await client.callTool({ name: "ut_get_assignment_status", arguments: { assignmentId: 100 } });
      expect(result.structuredContent).toMatchObject({
        ok: true,
        data: {
          assignmentId: 100,
          status: "submitted",
          graded: true,
          gradeDisplay: "90,00 / 100,00",
          feedbackText: "Good work.",
        },
      });
    });
  });

  it("returns validation errors before calling Moodle", async () => {
    const getCourseContents = vi.fn();
    await withClient(fakeMoodle({ getCourseContents }), async (client) => {
      const result = await client.callTool({ name: "ut_get_course_contents", arguments: { courseId: -1 } });
      expect(result.isError).toBe(true);
      expect(getCourseContents).not.toHaveBeenCalled();
    });
  });

  it("returns safe authentication errors", async () => {
    const moodle = fakeMoodle({
      getSiteInfo: async () => { throw new ToolFailure("AUTH_REQUIRED", "Moodle rejected the configured token."); },
    });
    await withClient(moodle, async (client) => {
      const result = await client.callTool({ name: "ut_get_connection_status", arguments: {} });
      expect(result.isError).toBe(true);
      expect(result.structuredContent).toMatchObject({
        ok: false,
        error: { code: "AUTH_REQUIRED", retryable: false },
      });
    });
  });
});

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { toolError, toolSuccess } from "../mcp/errors.js";
import { decodeCursor, encodeCursor } from "../mcp/pagination.js";
import { cursorSchema, idSchema, limitSchema } from "../mcp/schemas.js";
import { toIsoTimestamp } from "../mcp/text.js";
import type { MoodleApi } from "../moodle/client.js";
import { warningMessages } from "../moodle/types.js";

export interface ForumToolContext {
  client: MoodleApi;
  baseUrl: string;
}

export function registerForumTools(server: McpServer, context: ForumToolContext): void {
  server.registerTool(
    "ut_list_forums",
    {
      title: "List UT forums",
      description: "List forum modules in a course using Moodle course contents.",
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      inputSchema: z.object({ courseId: idSchema, limit: limitSchema, cursor: cursorSchema }),
      outputSchema: z.object({
        ok: z.literal(true),
        data: z.object({
          forums: z.array(z.object({
            forumId: z.number().int().positive(),
            courseId: z.number().int().positive(),
            courseModuleId: z.number().int().positive(),
            name: z.string(),
            sectionName: z.string(),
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
        const sections = await context.client.getCourseContents(courseId);
        const forums = sections.flatMap((section) =>
          (section.modules ?? [])
            .filter((module) => module.modname === "forum" && module.uservisible !== false)
            .map((module) => ({
              forumId: module.instance,
              courseId,
              courseModuleId: module.id,
              name: module.name,
              sectionName: section.name,
              url: module.url ?? `${context.baseUrl}/mod/forum/view.php?id=${module.id}`,
            })),
        );
        const page = forums.slice(offset, offset + limit);
        const nextCursor = offset + page.length < forums.length ? encodeCursor(offset + page.length) : null;
        return toolSuccess({ forums: page, nextCursor });
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "ut_list_discussions",
    {
      title: "List UT forum discussions",
      description: "List discussions in a forum with opaque pagination.",
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      inputSchema: z.object({ forumId: idSchema, limit: limitSchema, cursor: cursorSchema }),
      outputSchema: z.object({
        ok: z.literal(true),
        data: z.object({
          discussions: z.array(z.object({
            discussionId: z.number().int().positive(),
            name: z.string(),
            groupId: z.number().int(),
            replyCount: z.number().int().nonnegative(),
            modifiedAt: z.string().datetime(),
            url: z.string(),
          })),
          nextCursor: z.string().nullable(),
        }),
        warnings: z.array(z.string()),
      }),
    },
    async ({ forumId, limit, cursor }) => {
      try {
        const offset = decodeCursor(cursor);
        const pageNumber = Math.floor(offset / limit);
        const response = await context.client.getForumDiscussions(forumId, pageNumber, limit);
        const discussions = response.discussions;
        const nextCursor = discussions.length === limit ? encodeCursor(offset + discussions.length) : null;
        return toolSuccess({
          discussions: discussions.map((discussion) => ({
            discussionId: discussion.id,
            name: discussion.name,
            groupId: discussion.groupid,
            replyCount: discussion.numreplies,
            modifiedAt: toIsoTimestamp(discussion.timemodified) ?? new Date(0).toISOString(),
            url: discussion.url ?? `${context.baseUrl}/discuss.php?d=${discussion.id}`,
          })),
          nextCursor,
        }, warningMessages(response.warnings));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "ut_get_forum_access",
    {
      title: "Get UT forum access",
      description: "Check whether the current account can view, reply to, or start discussions in a forum.",
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      inputSchema: z.object({ forumId: idSchema }),
      outputSchema: z.object({
        ok: z.literal(true),
        data: z.object({
          forumId: z.number().int().positive(),
          canViewDiscussions: z.boolean(),
          canStartDiscussion: z.boolean(),
          canReply: z.boolean(),
          canCreateAttachment: z.boolean(),
          canDeleteOwnPost: z.boolean(),
        }),
        warnings: z.array(z.string()),
      }),
    },
    async ({ forumId }) => {
      try {
        const access = await context.client.getForumAccess(forumId);
        return toolSuccess({
          forumId,
          canViewDiscussions: access.canviewdiscussion,
          canStartDiscussion: access.canstartdiscussion,
          canReply: access.canreplypost,
          canCreateAttachment: access.cancreateattachment ?? false,
          canDeleteOwnPost: access.candeleteownpost ?? false,
        }, warningMessages(access.warnings));
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

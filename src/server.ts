import { McpServer } from "@modelcontextprotocol/server";
import type { AppConfig } from "./config.js";
import { MoodleClient, type MoodleApi } from "./moodle/client.js";
import { registerAssignmentTools } from "./tools/assignments.js";
import { registerCalendarTools } from "./tools/calendar.js";
import { registerConnectionTools } from "./tools/connection.js";
import { registerCourseTools } from "./tools/courses.js";
import { registerForumTools } from "./tools/forums.js";
import { registerGradeTools } from "./tools/grades.js";

export function createServer(config: AppConfig, client: MoodleApi = new MoodleClient(config)): McpServer {
  const server = new McpServer(
    { name: "ut-tuton-mcp", version: "0.1.0" },
    { maxToolInputElements: 1_000 },
  );
  const context = { client, baseUrl: config.baseUrl };

  registerConnectionTools(server, client);
  registerCourseTools(server, context);
  registerForumTools(server, context);
  registerAssignmentTools(server, context);
  registerGradeTools(server, client);
  registerCalendarTools(server, context);

  return server;
}

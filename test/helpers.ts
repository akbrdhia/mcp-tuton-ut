import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createMcpHandler } from "@modelcontextprotocol/server";
import type { AppConfig } from "../src/config.js";
import type { MoodleApi } from "../src/moodle/client.js";
import { createServer } from "../src/server.js";

export const testConfig: AppConfig = {
  baseUrl: "https://moodle.test",
  token: "test-token",
  timeoutMs: 5_000,
};

export function fakeMoodle(overrides: Partial<MoodleApi> = {}): MoodleApi {
  return {
    getSiteInfo: async () => ({
      sitename: "Test Moodle",
      release: "4.5",
      version: "2024100700",
      siteurl: "https://moodle.test",
      userid: 1,
    }),
    getAssignments: async () => ({
      courses: [{
        id: 10,
        fullname: "Test Course",
        shortname: "TEST101",
        assignments: [{ id: 100, cmid: 1_000, name: "Assignment 1", duedate: 2_000_000_000, cutoffdate: 2_000_086_400 }],
      }],
      warnings: [],
    }),
    getCourseContents: async () => [{
      id: 1,
      name: "Session 1",
      summary: "<p>Welcome</p>",
      modules: [{
        id: 2_000,
        instance: 20,
        modname: "forum",
        name: "Discussion 1",
        description: "<p>Discuss <strong>week one</strong>.</p>",
        url: "https://moodle.test/mod/forum/view.php?id=2000",
        uservisible: true,
      }],
    }],
    getForums: async () => ({ forums: [], warnings: [] }),
    getForumAccess: async () => ({
      canviewdiscussion: true,
      canstartdiscussion: true,
      canreplypost: true,
      cancreateattachment: true,
      candeleteownpost: true,
      warnings: [],
    }),
    getForumDiscussions: async () => ({
      discussions: [{ id: 30, name: "Topic 1", groupid: -1, timemodified: 1_900_000_000, numreplies: 2 }],
      warnings: [],
    }),
    getSubmissionStatus: async () => ({
      lastattempt: { submission: { id: 50, status: "submitted", timesubmitted: 1_900_000_100 } },
      feedback: {
        grade: { grade: "90.00000", timemodified: 1_900_000_200 },
        gradefordisplay: "90,00 / 100,00",
        plugins: [{ editorfields: [{ name: "comments", text: "<p>Good work.</p>" }] }],
      },
      assignmentdata: { duedate: 2_000_000_000, cutoffdate: 2_000_086_400 },
      warnings: [],
    }),
    getGradeItems: async () => ({
      usergrades: [{ courseid: 10, gradeitems: [{ id: 60, itemname: "Attendance", itemtype: "mod", rawgrade: 100, gradeformatted: "100,00", feedback: null }] }],
      warnings: [],
    }),
    getUpcomingCalendar: async () => ({ events: [], warnings: [] }),
    ...overrides,
  };
}

export async function withClient(moodle: MoodleApi, run: (client: Client) => Promise<void>): Promise<void> {
  const handler = createMcpHandler(() => createServer(testConfig, moodle));
  const transport = new StreamableHTTPClientTransport(new URL("https://test.local/mcp"), {
    fetch: (url, init) => handler.fetch(new Request(url, init)),
  });
  const client = new Client({ name: "ut-tuton-mcp-tests", version: "1.0.0" }, { versionNegotiation: { mode: "auto" } });

  try {
    await client.connect(transport);
    await run(client);
  } finally {
    await client.close();
    await handler.close();
  }
}

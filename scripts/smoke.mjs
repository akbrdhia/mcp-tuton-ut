import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const client = new Client({ name: "ut-tuton-mcp-smoke", version: "1.0.0" });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: ["dist/index.js"],
  env: {
    UT_MOODLE_URL: "https://elearning.ut.ac.id",
    UT_MOODLE_TOKEN: "smoke-test-token",
  },
  stderr: "pipe",
});

try {
  await client.connect(transport);
  const { tools } = await client.listTools();
  assert.equal(tools.length, 11);
  assert.ok(tools.every((tool) => tool.annotations?.readOnlyHint === true));
  console.log(JSON.stringify({ status: "ok", transport: "stdio", toolCount: tools.length, tools: tools.map((tool) => tool.name) }, null, 2));
} finally {
  await client.close();
}

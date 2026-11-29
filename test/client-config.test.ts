import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { backupConfig, detectClients, writeJsonServerConfig } from "../src/auth/clients.js";

describe("MCP client configuration", () => {
  it("resolves native global paths for oh-my-pi, Pi, Cursor, and VS Code", () => {
    const home = "/home/test";
    const clients = detectClients({ home, env: { PATH: "" }, pathExists: () => false });
    const paths = Object.fromEntries(clients.map((client) => [client.id, client.configPath]));
    expect(paths["oh-my-pi"]).toBe("/home/test/.omp/agent/mcp.json");
    expect(paths.pi).toBe("/home/test/.pi/agent/mcp.json");
    expect(paths.cursor).toBe("/home/test/.cursor/mcp.json");
    expect(paths.vscode).toBe("/home/test/.copilot/mcp-config.json");
  });

  it("honors OMP profile and Pi agent directory overrides", () => {
    const home = "/home/test";
    const clients = detectClients({
      home,
      env: { PATH: "", OMP_PROFILE: "work", PI_CODING_AGENT_DIR: "/custom/pi" },
      pathExists: () => false,
    });
    expect(clients.find((client) => client.id === "oh-my-pi")?.configPath).toBe("/home/test/.omp/profiles/work/agent/mcp.json");
    expect(clients.find((client) => client.id === "pi")?.configPath).toBe("/custom/pi/mcp.json");
  });

  it("merges the server without removing unrelated configuration and creates a backup", () => {
    const directory = mkdtempSync(join(tmpdir(), "ut-mcp-clients-"));
    try {
      const path = join(directory, "nested", "mcp.json");
      mkdirSync(join(directory, "nested"), { recursive: true });
      writeFileSync(path, JSON.stringify({ theme: "dark", mcpServers: { existing: { command: "other" } } }));
      const backup = backupConfig(path);
      writeJsonServerConfig(path, { type: "stdio", command: "/usr/bin/node", args: ["/tmp/server.js"] });
      const output = JSON.parse(readFileSync(path, "utf8"));
      expect(output.theme).toBe("dark");
      expect(output.mcpServers.existing).toEqual({ command: "other" });
      expect(output.mcpServers["ut-tuton"]).toEqual({ type: "stdio", command: "/usr/bin/node", args: ["/tmp/server.js"] });
      expect(backup).not.toBeNull();
      expect(readFileSync(backup!, "utf8")).toContain("existing");
      if (process.platform !== "win32") expect(statSync(path).mode & 0o777).toBe(0o600);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("rejects invalid existing JSON instead of overwriting it", () => {
    const directory = mkdtempSync(join(tmpdir(), "ut-mcp-invalid-"));
    try {
      const path = join(directory, "mcp.json");
      writeFileSync(path, "not-json");
      expect(() => writeJsonServerConfig(path, { command: "node" })).toThrow("not valid JSON");
      expect(readFileSync(path, "utf8")).toBe("not-json");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

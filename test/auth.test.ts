import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { requestMoodleToken } from "../src/auth/login.js";
import { getConfigPath, readStoredConfig, writeStoredConfig } from "../src/auth/storage.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Moodle login", () => {
  it("exchanges credentials for a token using a POST body", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json({
      token: "moodle-token",
      privatetoken: "private-token",
    }));
    vi.stubGlobal("fetch", fetchMock);

    const token = await requestMoodleToken("https://elearning.ut.ac.id", {
      username: "student@ut.ac.id",
      password: "secret-password",
    });

    expect(token).toBe("moodle-token");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://elearning.ut.ac.id/login/token.php");
    expect(String(url)).not.toContain("student@ut.ac.id");
    expect(String(url)).not.toContain("secret-password");
    const body = new URLSearchParams(String(init?.body));
    expect(body.get("service")).toBe("moodle_mobile_app");
    expect(body.get("username")).toBe("student@ut.ac.id");
    expect(body.get("password")).toBe("secret-password");
  });

  it("returns a safe error for invalid credentials", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      error: "invalid username or password",
      errorcode: "invalidlogin",
      debuginfo: "secret-password",
    })));

    await expect(requestMoodleToken("https://elearning.ut.ac.id", {
      username: "student@ut.ac.id",
      password: "secret-password",
    })).rejects.toMatchObject({ code: "AUTH_REQUIRED" });
  });
});

describe("stored Moodle configuration", () => {
  it("stores only the URL and token with owner-only permissions", () => {
    const directory = mkdtempSync(join(tmpdir(), "ut-tuton-mcp-"));
    try {
      const path = writeStoredConfig({ moodleUrl: "https://elearning.ut.ac.id", token: "moodle-token" }, directory);
      expect(path).toBe(getConfigPath(directory));
      expect(readStoredConfig(directory)).toEqual({ moodleUrl: "https://elearning.ut.ac.id", token: "moodle-token" });
      const contents = readFileSync(path, "utf8");
      expect(contents).not.toContain("password");
      expect(contents).not.toContain("privatetoken");
      if (process.platform !== "win32") expect(statSync(path).mode & 0o777).toBe(0o600);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

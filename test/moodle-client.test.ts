import { once } from "node:events";
import { setImmediate } from "node:timers/promises";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToolFailure } from "../src/mcp/errors.js";
import { MoodleClient } from "../src/moodle/client.js";
import { testConfig } from "./helpers.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

function clientWithToken(token = "secret-token"): MoodleClient {
  return new MoodleClient({ ...testConfig, token });
}

describe("MoodleClient", () => {
  it("sends credentials in a POST body and never in the URL", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ sitename: "UT" }));
    vi.stubGlobal("fetch", fetchMock);

    await clientWithToken().getSiteInfo();

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://moodle.test/webservice/rest/server.php");
    expect(String(url)).not.toContain("secret-token");
    expect(init?.method).toBe("POST");
    const body = new URLSearchParams(String(init?.body));
    expect(body.get("wstoken")).toBe("secret-token");
    expect(body.get("wsfunction")).toBe("core_webservice_get_site_info");
    expect(body.get("moodlewsrestformat")).toBe("json");
  });

  it("serializes requests for one Moodle token", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn()
      .mockImplementationOnce(async () => {
        await once(controller.signal, "abort");
        return Response.json({ courses: [] });
      })
      .mockResolvedValueOnce(Response.json({ sitename: "UT" }));
    vi.stubGlobal("fetch", fetchMock);
    const client = clientWithToken();

    const first = client.getAssignments();
    const second = client.getSiteInfo();
    await setImmediate();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    controller.abort();
    await Promise.all([first, second]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("maps invalid tokens without exposing upstream details", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      error: "invalid token",
      errorcode: "invalidtoken",
      debuginfo: "secret-token",
    })));

    const failure = await clientWithToken().getSiteInfo().catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ToolFailure);
    expect(failure).toMatchObject({ code: "AUTH_REQUIRED", retryable: false });
    if (!(failure instanceof Error)) throw new Error("Expected an Error instance");
    expect(failure.message).not.toContain("secret-token");
  });

  it("marks server failures retryable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("unavailable", { status: 503 })));
    await expect(clientWithToken().getSiteInfo()).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
      retryable: true,
    });
  });

  it("rejects malformed upstream JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("not-json", { status: 200 })));
    await expect(clientWithToken().getSiteInfo()).rejects.toMatchObject({ code: "INVALID_UPSTREAM_RESPONSE" });
  });
});

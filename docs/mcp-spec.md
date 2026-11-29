# UT Tutorial MCP Specification

## Server

- Name: `ut-tuton-mcp`
- Version: `0.1.0`
- Transport: stdio
- Runtime: Node.js 20 or later
- Protocol SDK: `@modelcontextprotocol/server` v2
- Default language: English

The server is read-only. It does not expose Moodle write functions.

## Tools

| Tool | Purpose |
|---|---|
| `ut_get_connection_status` | Verify the token and return site metadata |
| `ut_list_courses` | List courses discovered through assignment enrollments |
| `ut_get_course_contents` | Return sections and visible modules |
| `ut_list_forums` | Derive forums from course contents |
| `ut_list_discussions` | List forum discussions |
| `ut_get_forum_access` | Read forum capabilities |
| `ut_list_assignments` | List assignments and deadlines |
| `ut_get_assignment_status` | Read submission state, grade, and feedback |
| `ut_get_grade_items` | Read course grade items |
| `ut_get_calendar_events` | Read upcoming calendar events |
| `ut_get_upcoming_deadlines` | Combine assignment and calendar deadlines |

## Response contract

Successful calls return:

```json
{
  "ok": true,
  "data": {},
  "warnings": []
}
```

Failed calls return `isError: true` and:

```json
{
  "ok": false,
  "error": {
    "code": "AUTH_REQUIRED",
    "message": "Moodle rejected the configured token.",
    "retryable": false
  }
}
```

Raw Moodle exceptions, stack traces, debug information, usernames, and tokens are never returned.

## Authentication

- `ut-tuton-mcp login` prompts for a UT email or Moodle username and a hidden password.
- The CLI exchanges those credentials at `POST /login/token.php` with service `moodle_mobile_app`.
- Usernames and passwords are never written to disk or logs.
- Only the returned Moodle token and site URL are stored in the user config directory with owner-only permissions.
- `UT_MOODLE_TOKEN` and `UT_MOODLE_URL` environment variables take precedence over stored values.
- Direct username/password exchange may fail for accounts that support browser SSO only.

## Client configuration

- `ut-tuton-mcp configure` detects supported clients and asks for explicit confirmation.
- Supported clients: oh-my-pi, OpenCode, Pi, Claude Code, Cursor, and VS Code Copilot.
- OpenCode, Pi, and Claude Code use their official registration CLI when available.
- Other clients use native user-level JSON configuration.
- Existing configuration files are backed up before changes.
- Tokens are never written into MCP client configuration.
- oh-my-pi respects `OMP_PROFILE`, `PI_PROFILE`, `PI_CONFIG_DIR`, and `PI_CODING_AGENT_DIR`.
- Pi respects `PI_CODING_AGENT_DIR`; VS Code respects `COPILOT_HOME`; OpenCode respects `XDG_CONFIG_HOME`.

## Data rules

- Moodle IDs are positive integers.
- Timestamps are ISO-8601 UTC strings.
- Pagination cursors are opaque and bounded to 50 records.
- HTML descriptions and feedback are converted to plain text.
- User identity fields are omitted.
- Requests for one token are serialized.
- Credentials are sent only in HTTPS POST bodies.

## UT-specific behavior

- Course discovery uses `mod_assign_get_assignments`, which was verified against UT.
- Forum discovery uses `core_course_get_contents` because UT returned an empty list from `mod_forum_get_forums_by_courses`.
- Forum thread bodies are not exposed yet: UT returned zero posts from `mod_forum_get_discussion_posts` and `invalidrecord` from the paginated variant.
- Calendar results may be empty even when the endpoint succeeds.

## Future write specification

Write support requires a separate implementation and explicit user confirmation:

1. `ut_prepare_forum_reply` creates an expiring, single-use preview without writing to Moodle.
2. The client displays the target, subject, and message to the user.
3. `ut_commit_forum_action` accepts only a user-approved preview.
4. The server rechecks forum permissions before calling Moodle.

Assignment submission is out of scope for v0.1.

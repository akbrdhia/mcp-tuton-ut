# UT Tutorial MCP

Read-only MCP server for Universitas Terbuka Moodle. It runs locally over stdio and exposes course, forum, assignment, grade, and calendar data. It does not modify Moodle.

## Setup

```bash
npm install
cp .env.example .env
```

Set `UT_MOODLE_TOKEN` in `.env`. Never commit or share the token.

## Run

```bash
npm run dev
```

Build and run the compiled server:

```bash
npm run build
node dist/index.js
```

## Verify

```bash
npm run check
npm run smoke
```

See [docs/mcp-spec.md](docs/mcp-spec.md) for the tool contract and UT-specific limitations.

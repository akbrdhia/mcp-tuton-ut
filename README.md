# Universitas Terbuka MCP (UT Tuton MCP)

Read-only Model Context Protocol server for Universitas Terbuka (UT) Tutorial Online, also called Tuton. Connect AI clients to Moodle courses, tutorial forums, assignments, grades, and deadlines without modifying university data.

## Install

```bash
curl -fsSLo ut-install.sh \
  https://raw.githubusercontent.com/akbrdhia/mcp-tuton-ut/v0.1.0/scripts/install.sh
bash ut-install.sh
```

Windows PowerShell:

```powershell
irm https://raw.githubusercontent.com/akbrdhia/mcp-tuton-ut/v0.1.0/scripts/install.ps1 | iex
```

Safer download-first option:

```powershell
Invoke-WebRequest `
  https://raw.githubusercontent.com/akbrdhia/mcp-tuton-ut/v0.1.0/scripts/install.ps1 `
  -OutFile install.ps1
Get-Content install.ps1
.\install.ps1
```

The installer asks for UT credentials, detects MCP clients, previews changes, and creates backups before configuring them. Supported clients: oh-my-pi, OpenCode, Pi, Claude Code, Cursor, and VS Code Copilot.

For a local trial:

```bash
bash scripts/install.sh --source .
```

Windows local trial:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install.ps1 -Source .
```

## Development setup

```bash
npm install
npm run login
```

Login asks for your UT email or Moodle username and password. It saves only the returned token in your user config with owner-only permissions; the password is never stored.

Environment variables can optionally override the saved configuration.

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

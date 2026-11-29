#!/usr/bin/env bash
set -euo pipefail

REPO_URL="https://github.com/akbrdhia/mcp-tuton-ut.git"
REF="${UT_MCP_REF:-v0.1.0}"
SOURCE_DIR=""
DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/ut-tuton-mcp"
BIN_DIR="${XDG_BIN_HOME:-$HOME/.local/bin}"
NO_LOGIN=0
NO_CONFIGURE=0

usage() {
  cat <<'EOF'
UT Tutorial MCP installer
Usage:
  bash install.sh [options]

Options:
  --source PATH       Install from a local source directory
  --ref REF           Git branch or tag to install (default: v0.1.0)
  --data-dir PATH     Server installation directory
  --bin-dir PATH      Directory for the ut-tuton-mcp command
  --no-login          Skip Moodle login
  --no-configure      Do not register an MCP client
  -h, --help          Show this help
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --source)
      SOURCE_DIR="${2:?--source requires a path}"
      shift 2
      ;;
    --ref)
      REF="${2:?--ref requires a value}"
      shift 2
      ;;
    --data-dir)
      DATA_DIR="${2:?--data-dir requires a path}"
      shift 2
      ;;
    --bin-dir)
      BIN_DIR="${2:?--bin-dir requires a path}"
      shift 2
      ;;
    --no-login)
      NO_LOGIN=1
      shift
      ;;
    --no-configure)
      NO_CONFIGURE=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [ "$(uname -s)" != "Linux" ] && [ "$(uname -s)" != "Darwin" ]; then
  echo "This installer supports Linux and macOS." >&2
  exit 1
fi

for command in node npm tar; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "Missing required command: $command" >&2
    exit 1
  fi
done

if ! node -e 'const major = Number(process.versions.node.split(".")[0]); if (major < 20) process.exit(1)'; then
  echo "Node.js 20 or later is required." >&2
  exit 1
fi

if [ -z "$SOURCE_DIR" ] && ! command -v git >/dev/null 2>&1; then
  echo "Git is required to download the server." >&2
  exit 1
fi

STAGE="$(mktemp -d "${TMPDIR:-/tmp}/ut-tuton-mcp.XXXXXX")"
trap 'rm -rf "$STAGE"' EXIT

echo "UT Tutorial MCP Installer"

if [ -n "$SOURCE_DIR" ]; then
  SOURCE_DIR="$(cd "$SOURCE_DIR" && pwd)"
  mkdir -p "$STAGE/repo"
  tar -C "$SOURCE_DIR" --exclude=.git --exclude=node_modules --exclude=dist -cf - . | tar -C "$STAGE/repo" -xf -
else
  git clone --depth 1 --branch "$REF" "$REPO_URL" "$STAGE/repo"
fi

cd "$STAGE/repo"
echo "Installing version: $(node -p "require('./package.json').version")"
npm ci
npm run build
chmod +x dist/index.js
node dist/index.js --help >/dev/null

mkdir -p "$(dirname "$DATA_DIR")"
if [ -e "$DATA_DIR" ]; then
  BACKUP="${DATA_DIR}.bak-$(date +%s)"
  mv "$DATA_DIR" "$BACKUP"
  echo "Previous installation backed up to: $BACKUP"
fi
mv "$STAGE/repo" "$DATA_DIR"

mkdir -p "$BIN_DIR"
ln -sfn "$DATA_DIR/dist/index.js" "$BIN_DIR/ut-tuton-mcp"

echo "Server installed to: $DATA_DIR"
echo "Command installed to: $BIN_DIR/ut-tuton-mcp"

if [ "$NO_LOGIN" -eq 0 ]; then
  node "$DATA_DIR/dist/index.js" login
fi

if [ "$NO_CONFIGURE" -eq 0 ]; then
  node "$DATA_DIR/dist/index.js" configure
else
  echo "No MCP client was configured."
  echo "Run: $BIN_DIR/ut-tuton-mcp configure"
fi

case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) echo "Add $BIN_DIR to your PATH to use the ut-tuton-mcp command." ;;
esac

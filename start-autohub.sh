#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Auto Hub - start on macOS or Linux
#
# Double-click this file (macOS: use start-autohub.command) or run:
#     ./start-autohub.sh
#
# It checks that Node.js is installed and new enough, opens the browser and
# starts the site on http://localhost:3000. Nothing is downloaded: the site runs
# from this folder, with no internet connection needed.
# ---------------------------------------------------------------------------
set -u
cd "$(dirname "$0")" || exit 1

say() { printf '%s\n' "$*"; }
fail() {
  say ""
  say "  $*"
  say ""
  say "  Press Enter to close this window."
  read -r _ || true
  exit 1
}

say ""
say "  Auto Hub - Car Showroom Management System"
say ""

if [ ! -f server.js ]; then
  fail "This file has to sit inside the Auto Hub folder, next to server.js."
fi

if ! command -v node >/dev/null 2>&1; then
  fail "Node.js is not installed. Install the LTS version from https://nodejs.org (version 22.13 or newer), then run this file again."
fi

if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=13)?0:1)'; then
  fail "The Node.js on this computer is $(node -v). Auto Hub needs 22.13 or newer. Install the LTS version from https://nodejs.org on top of the old one."
fi

if command -v lsof >/dev/null 2>&1 && lsof -i :3000 -sTCP:LISTEN >/dev/null 2>&1; then
  say "  Port 3000 is already in use, so Auto Hub may already be running."
  say "  Open http://localhost:3000 in your browser."
  say ""
  exit 0
fi

URL="http://localhost:3000"
say "  Auto Hub is starting. Your browser will open by itself."
say "  Keep this window open while you use the site."
say "  To stop Auto Hub: close this window, or press Ctrl+C."
say ""
say "  ------------------------------------------------------------"
say ""

( sleep 3
  if command -v open >/dev/null 2>&1; then open "$URL"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL" >/dev/null 2>&1
  fi ) &

exec node server.js

#!/bin/sh
# Runs each time the editor connects to the codespace (postAttachCommand in devcontainer.json).
cd "$(dirname "$0")/.." || exit 1

# 1. Get the newest version of the site from GitHub, so new games show up.
#    --ff-only never overwrites your own work: if you have commits that aren't on GitHub,
#    or edits that clash with the update, it skips the update and the site runs as it is.
if timeout 60 git pull --ff-only --quiet; then
  echo "Site is up to date with GitHub."
else
  echo "Skipped updating from GitHub (no connection, or your own changes clash). The site runs as it is."
fi

# 2. Start the site on port 8080, unless it is already running.
if curl -s -o /dev/null --max-time 3 http://localhost:8080/; then
  echo "The site is already running on port 8080."
  exit 0
fi
exec python3 .devcontainer/serve.py

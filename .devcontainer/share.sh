#!/usr/bin/env bash
# Makes port 8080 of this codespace public so other people can open the site.
# Fallback for schools where GitHub Pages is blocked. See README.md.

cat <<'WARN'
Before you continue, read this:
  - GitHub's Codespaces terms say a codespace should not host a
    production-facing site or be used for things unrelated to developing or
    testing the project. Misuse can lose you Codespaces access or get the
    repository disabled. Use this at your own risk.
  - The link only works while your codespace is running. It goes to sleep
    after about 30 minutes without activity, and it uses your free monthly
    Codespaces hours.

WARN

manual_steps() {
  cat <<'STEPS'
To do it by hand instead:
  1. Open the "Ports" tab (next to Terminal at the bottom of the editor).
  2. Right-click the row for port 8080.
  3. Choose Port Visibility, then Public.
  4. Copy the address from the "Forwarded Address" column and share it.
STEPS
}

if [ -z "${CODESPACE_NAME:-}" ]; then
  echo "This script only works inside a GitHub Codespace (CODESPACE_NAME is not set)."
  manual_steps
  exit 1
fi

if command -v gh >/dev/null 2>&1 && gh codespace ports visibility 8080:public -c "$CODESPACE_NAME"; then
  echo
  echo "Port 8080 is now public. Share this link:"
  echo "https://${CODESPACE_NAME}-8080.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}/"
  exit 0
fi

echo
echo "Could not make port 8080 public. Your account or organization may not allow it."
manual_steps
exit 1

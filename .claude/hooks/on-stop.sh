#!/bin/bash
# Stop hook: in cloud sessions, Claude can only finish once scripts/check.sh passes (gives up after 3 tries).
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
if bash scripts/check.sh > /tmp/check.log 2>&1 < /dev/null; then
  rm -f /tmp/check.tries
  exit 0
fi
echo x >> /tmp/check.tries
if [ "$(wc -l < /tmp/check.tries)" -gt 3 ]; then
  rm -f /tmp/check.tries
  echo '{"systemMessage": "scripts/check.sh is still failing after three tries"}'
  exit 0
fi
{
  echo "scripts/check.sh failed:"
  tail -n 80 /tmp/check.log | tail -c 8000
  echo "Fix the cause. Do not weaken or skip the checks; if something outside the repo blocks you, say so and stop."
} >&2
echo "Checks failed"
exit 2

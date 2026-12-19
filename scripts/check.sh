#!/usr/bin/env bash
# The same checks CI runs. Works from a fresh clone; exits non-zero on the first failure.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d node_modules ] || npm ci --no-audit --no-fund
npm run lint
npm run build
echo "check.sh: all checks passed"

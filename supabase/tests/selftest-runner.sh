#!/usr/bin/env bash
# =============================================================================================
# LOCAL MOCK ONLY. Self-test for run-local-mock.sh: proves the runner cannot pass falsely.
# Builds throwaway bad test directories in a temp dir (never committed as real tests), points the
# runner at them with TEST_DIR, and requires each to exit NON-ZERO with the expected reason:
#   (a) an empty test file   (b) a failing assertion   (c) a SQL error   (d) zero test files
# Usage (repo root):  bash supabase/tests/selftest-runner.sh      Exit 0 only if all four cases are caught.
# =============================================================================================
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
RUNNER="$HERE/run-local-mock.sh"
T="$(mktemp -d)"; chmod 755 "$T"
trap 'rm -rf "$T"' EXIT
BAD=0
copy_real() { mkdir -p "$1"; cp "$HERE"/0[134]-*.test.sql "$1/"; }

check() { # check <label> <dir> <expected reason regex>
  local label="$1" dir="$2" want="$3" st
  TEST_DIR="$dir" MOCK_DB=rowan_runner_selftest bash "$RUNNER" > "$T/out.txt" 2>&1; st=$?
  if [ "$st" -ne 0 ] && grep -Eq "$want" "$T/out.txt"; then
    echo "ok - $label: runner exited $st with the expected reason"
    grep -E "^  FAILED:" "$T/out.txt" | head -3 | sed 's/^/        /'
  else
    echo "not ok - $label: exit=$st, expected non-zero and reason /$want/"; tail -15 "$T/out.txt" | sed 's/^/        /'; BAD=$((BAD+1))
  fi
}

copy_real "$T/a"; : > "$T/a/04-sharing-assigned-coach.test.sql"
check "(a) empty test file" "$T/a" "section 04.*only 0 'ok - '"

copy_real "$T/b"; echo "select rowan_test.ok(false, 'deliberate failing assertion');" >> "$T/b/04-sharing-assigned-coach.test.sql"
check "(b) failing assertion" "$T/b" "section 04.*1 failing assertion"

copy_real "$T/c"; echo "select 1/0;" >> "$T/c/04-sharing-assigned-coach.test.sql"
check "(c) SQL error" "$T/c" "section 04.*psql exited with status [1-9]"

mkdir -p "$T/d"
check "(d) zero test files" "$T/d" "test file missing"

echo "== RUNNER SELF-TEST (local mock): $((4-BAD)) of 4 bad cases correctly rejected =="
[ "$BAD" -eq 0 ]

#!/usr/bin/env bash
# =============================================================================================
# LOCAL MOCK ONLY. NOT A REAL SUPABASE DATABASE.
# Creates a throwaway database on a local PostgreSQL 16, loads the Supabase stand-in
# (tests/mock/00-supabase-local-mock.sql), applies supabase/migrations/*.sql in order, runs the RLS
# tests and the manual promotion script's refusal/success cases, then drops the database.
#
# Usage (repo root):  bash supabase/tests/run-local-mock.sh
# Needs: a running local PostgreSQL you can reach as a superuser (default: `su postgres`).
# Env:   PSQL_AS (default "su postgres -c"), MOCK_DB (default rowan_auth_local_mock)
# Exit:  0 only if every check passed.
# =============================================================================================
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DB="${MOCK_DB:-rowan_auth_local_mock}"
WORK="$(mktemp -d)"
chmod 755 "$WORK"
trap 'rm -rf "$WORK"' EXIT
PASS=0; FAIL=0

run_psql() { # run_psql <file> [extra psql args...]; prints output, returns psql status
  local f="$1"; shift
  cp "$f" "$WORK/in.sql"; chmod 644 "$WORK/in.sql"
  su postgres -c "psql -X -q -v ON_ERROR_STOP=1 -At -d '$DB' $* -f '$WORK/in.sql'" 2>&1
}

tally() { # count ok / not ok lines in stdin, echo them
  while IFS= read -r line; do
    echo "  $line"
    case "$line" in
      "ok - "*) PASS=$((PASS+1));;
      "not ok - "*) FAIL=$((FAIL+1));;
    esac
  done
}

expect() { # expect <label> <file> <regex-that-must-appear> [psql args]
  local label="$1" file="$2" want="$3"; shift 3
  local out; out="$(run_psql "$file" "$@")"
  if grep -Eq "$want" <<<"$out"; then
    echo "  ok - $label"; PASS=$((PASS+1))
  else
    echo "  not ok - $label"; echo "$out" | sed 's/^/      /'; FAIL=$((FAIL+1))
  fi
}

part() { # part <n> : extract PART n of the manual promotion script
  awk -v n="$1" '$0 ~ ">>> PART "n"[ :]" {on=1} on {print} $0 ~ "<<< END PART "n"$" {on=0}' \
    "$ROOT/supabase/manual/promote-super-admin.sql"
}

fill() { # fill <id> <email> : substitute the placeholders
  sed -e "s/PASTE-AUTH-USER-ID-FROM-PART-1/$1/g" -e "s/owner-candidate@example.com/$2/g"
}

echo "== LOCAL MOCK (plain PostgreSQL + Supabase stand-in), NOT real Supabase =="
su postgres -c "psql -X -q -At -c 'select version()'" | sed 's/^/   /'
su postgres -c "dropdb --if-exists '$DB'" && su postgres -c "createdb '$DB'" || { echo "cannot create $DB"; exit 2; }

echo "-- load mock + migrations"
for f in "$ROOT/supabase/tests/mock/00-supabase-local-mock.sql" "$ROOT"/supabase/migrations/*.sql "$ROOT/supabase/tests/00-test-helpers.sql"; do
  if out="$(run_psql "$f")"; then echo "  ok - applied $(basename "$f")"; PASS=$((PASS+1))
  else echo "  not ok - applied $(basename "$f")"; echo "$out" | sed 's/^/      /'; FAIL=$((FAIL+1)); fi
done

echo "-- 01 profiles and roles"
tally < <(run_psql "$ROOT/supabase/tests/01-profiles-and-roles.test.sql")

echo "-- 02 manual promotion script (supabase/manual/promote-super-admin.sql)"
R=00000000-0000-4000-8000-00000000000c; U=00000000-0000-4000-8000-00000000000d
C2=00000000-0000-4000-8000-00000000000e; A=00000000-0000-4000-8000-00000000000a
part 1 | fill x demo-coach@example.com > "$WORK/p1.sql"
expect "PART 1 is read-only and returns exactly the one candidate row" "$WORK/p1.sql" \
  "^$R\|demo-coach@example.com\|t\|.*\|google\|google\|.*\|client\|f\|0$" "-c 'set default_transaction_read_only = on'"
part 2 > "$WORK/p2-placeholder.sql"
expect "PART 2 refuses while placeholders are unchanged" "$WORK/p2-placeholder.sql" "REFUSED: paste the auth_user_id"
part 2 | fill "$U" unverified@example.com > "$WORK/p2-unverified.sql"
expect "PART 2 refuses an unverified identity" "$WORK/p2-unverified.sql" "REFUSED: identity not verified"
part 2 | fill "$R" juniper.vale@example.com > "$WORK/p2-mismatch.sql"
expect "PART 2 refuses when id and email do not match one user" "$WORK/p2-mismatch.sql" "REFUSED: id and email do not identify exactly one user"
part 3 | fill "$R" demo-coach@example.com > "$WORK/p3-early.sql"   # coach role is NOT granted yet; just prove PART 2 alone
part 2 | fill "$R" demo-coach@example.com > "$WORK/p2-ok.sql"
expect "PART 2 promotes the verified candidate" "$WORK/p2-ok.sql" "PROMOTED: $R"
part 2 | fill "$C2" second-admin@example.com > "$WORK/p2-dup.sql"
expect "PART 2 refuses a second super admin" "$WORK/p2-dup.sql" "REFUSED: a super admin already exists"
expect "PART 2 refuses to re-run on the same user" "$WORK/p2-ok.sql" "REFUSED: a super admin already exists"
printf "begin; select set_config('app.allow_role_change','owner-manual',true); update public.profiles set is_super_admin = true where id = '%s'; commit;\n" "$C2" > "$WORK/dup-direct.sql"
expect "unique index blocks a second super admin even via direct owner SQL" "$WORK/dup-direct.sql" "profiles_single_super_admin"
printf "select role, is_super_admin from public.profiles where id = '%s';\n" "$R" > "$WORK/check.sql"
expect "promotion set only is_super_admin (role stays client)" "$WORK/check.sql" "^client\|t$"
part 3 | fill "$U" unverified@example.com > "$WORK/p3-unverified.sql"
expect "PART 3 refuses an unverified identity" "$WORK/p3-unverified.sql" "REFUSED: not exactly one verified"

echo "-- 03 sharing: super admin alone, group member, unrelated coach"
tally < <(run_psql "$ROOT/supabase/tests/03-sharing-super-admin-only.test.sql")

echo "-- PART 3: coach role for the verified super admin"
expect "PART 3 grants the coach role to the verified candidate" "$WORK/p3-early.sql" "COACH ROLE GRANTED: $R"

echo "-- 04 sharing: assigned coach"
tally < <(run_psql "$ROOT/supabase/tests/04-sharing-assigned-coach.test.sql")

su postgres -c "dropdb --if-exists '$DB'"
echo "== LOCAL MOCK RESULT: $PASS passed, $FAIL failed (NOT a real Supabase database) =="
[ "$FAIL" -eq 0 ]

-- LOCAL MOCK ONLY (not real Supabase). Tiny TAP-style helpers for the RLS tests.
create schema rowan_test;
grant usage on schema rowan_test to anon, authenticated;

create function rowan_test.ok(cond boolean, descr text) returns text language sql as $$
  select case when coalesce(cond, false) then 'ok - ' else 'not ok - ' end || descr
$$;

-- Passes when the statement raises any error (permission denied, RLS violation, guard trigger ...).
create function rowan_test.throws(stmt text, descr text) returns text language plpgsql as $$
begin
  execute stmt;
  return 'not ok - ' || descr || ' (statement succeeded)';
exception when others then
  return 'ok - ' || descr || ' [' || sqlstate || ': ' || left(sqlerrm, 90) || ']';
end $$;

-- Passes when the statement succeeds.
create function rowan_test.lives(stmt text, descr text) returns text language plpgsql as $$
begin
  execute stmt;
  return 'ok - ' || descr;
exception when others then
  return 'not ok - ' || descr || ' [' || sqlstate || ': ' || left(sqlerrm, 90) || ']';
end $$;

-- Rows touched by an UPDATE/DELETE (RLS silently filters rows instead of raising).
create function rowan_test.affected(stmt text) returns int language plpgsql as $$
declare n int;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end $$;

-- Passes only when the statement fails with the given SQLSTATE.
create function rowan_test.throws_code(stmt text, code text, descr text) returns text language plpgsql as $$
begin
  execute stmt;
  return 'not ok - ' || descr || ' (statement succeeded)';
exception when others then
  if sqlstate = code then return 'ok - ' || descr || ' [' || sqlstate || ': ' || left(sqlerrm, 90) || ']'; end if;
  return 'not ok - ' || descr || ' [expected ' || code || ', got ' || sqlstate || ': ' || left(sqlerrm, 90) || ']';
end $$;

grant execute on all functions in schema rowan_test to anon, authenticated;

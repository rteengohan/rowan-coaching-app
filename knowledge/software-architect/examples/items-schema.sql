-- Worked example (NOT RUN: no Postgres/Supabase in this environment). Sketch only.
create table public.items (
  id uuid primary key,                       -- client-generated at capture: retries upsert, never duplicate
  client_id uuid not null references auth.users(id),
  visibility text not null check (visibility in ('private','shared')),
  status text not null default 'draft',
  body text,
  media_path text,                           -- media/{client_id}/{id}/...
  created_at timestamptz not null default now()
);
alter table public.items enable row level security;
create policy "client owns items" on public.items
  for all using (client_id = auth.uid()) with check (client_id = auth.uid());
create policy "coach reads shared items" on public.items
  for select using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'coach' and visibility = 'shared');

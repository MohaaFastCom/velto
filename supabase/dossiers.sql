-- VELTO · table des dossiers (analyses enregistrées), synchronisée par js/app.js
create table if not exists public.dossiers (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  data jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.dossiers enable row level security;
create policy "dossiers_select_own" on public.dossiers for select using (auth.uid() = user_id);
create policy "dossiers_insert_own" on public.dossiers for insert with check (auth.uid() = user_id);
create policy "dossiers_update_own" on public.dossiers for update using (auth.uid() = user_id);
create policy "dossiers_delete_own" on public.dossiers for delete using (auth.uid() = user_id);
create index if not exists dossiers_user_created on public.dossiers (user_id, created_at desc);

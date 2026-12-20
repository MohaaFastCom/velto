-- VELTO · dossiers personnalisés (nom, couleur, voitures rangées dans l'ordre choisi), synchronisés par js/folders.js
create table if not exists public.dossier_folders (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  data jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.dossier_folders enable row level security;
create policy "folders_select_own" on public.dossier_folders for select using (auth.uid() = user_id);
create policy "folders_insert_own" on public.dossier_folders for insert with check (auth.uid() = user_id);
create policy "folders_update_own" on public.dossier_folders for update using (auth.uid() = user_id);
create policy "folders_delete_own" on public.dossier_folders for delete using (auth.uid() = user_id);
create index if not exists folders_user_created on public.dossier_folders (user_id, created_at);

-- VELTO · réponses de la page « Parle-nous de toi » (à lancer une fois dans Supabase → SQL Editor)
create table if not exists public.user_onboarding (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  email text,
  first_name text not null,
  usage text not null,
  who text,
  source text,
  country text,
  region text,
  created_at timestamptz not null default now()
);
alter table public.user_onboarding enable row level security;
create policy "onb_select_own" on public.user_onboarding for select using (auth.uid() = user_id);
create policy "onb_insert_own" on public.user_onboarding for insert with check (auth.uid() = user_id);
create policy "onb_update_own" on public.user_onboarding for update using (auth.uid() = user_id);

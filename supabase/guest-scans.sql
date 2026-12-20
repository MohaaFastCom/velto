-- VELTO · 3 analyses sans compte + questionnaire après chaque scan
-- À lancer UNE FOIS dans Supabase → SQL Editor (après plans.sql et pack.sql). Peut être relancé sans risque.
--
-- AVANT de lancer, dans le dashboard Supabase :
--   Authentication → Sign In / Providers → activer « Allow anonymous sign-ins »
--   Authentication → Sign In / Providers → activer « Allow manual linking » (pour lier Google à un compte invité)
--   (recommandé) Authentication → Attack Protection → activer un CAPTCHA, pour limiter les créations de comptes invités en masse
--
-- Principe : le visiteur reçoit un vrai compte invisible (auth anonyme) avec 3 analyses.
-- Quand il crée son compte, c'est le MÊME compte qui est complété (email + mot de passe) : il garde ses dossiers et son solde.

-- 1) Un profil peut exister sans email (compte invité)
alter table public.profiles alter column email drop not null;

-- 2) Crée le profil d'un invité si le trigger d'inscription ne l'a pas fait (3 analyses offertes)
create or replace function public.velto_ensure_profile()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.profiles (id, email, plan, scans_remaining, is_pro)
  values (auth.uid(), (select email from auth.users where id = auth.uid()), 'decouverte', 3, false)
  on conflict (id) do nothing;
end $$;
revoke all on function public.velto_ensure_profile() from public, anon;
grant execute on function public.velto_ensure_profile() to authenticated;

-- 3) Quand l'invité ajoute son email, on le recopie dans son profil (sert au webhook Stripe en secours)
create or replace function public.velto_sync_profile_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = new.email where id = new.id and email is distinct from new.email;
  return new;
end $$;
drop trigger if exists velto_sync_email on auth.users;
create trigger velto_sync_email after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function public.velto_sync_profile_email();

-- 4) Anti-abus : un même réseau ne peut pas fabriquer des comptes invités à l'infini.
--    Les fonctions Netlify (ad.js, scan.js) envoient une empreinte (hash) de l'IP, jamais l'IP en clair.
create table if not exists public.anon_ip_scans (
  id         bigint generated always as identity primary key,
  ip_hash    text not null,
  user_id    uuid,
  created_at timestamptz not null default now()
);
create index if not exists anon_ip_scans_ip_idx on public.anon_ip_scans (ip_hash, created_at desc);
alter table public.anon_ip_scans enable row level security; -- aucune politique : réservé aux fonctions ci-dessous

-- Retourne true si le scan invité est autorisé (et l'enregistre), false si le réseau a atteint sa limite.
-- Les comptes réels (non invités) passent toujours. Limite par défaut : 9 scans invités / réseau / 30 jours.
create or replace function public.velto_anon_gate(p_ip text, p_max int default 9)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then return false; end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false then return true; end if;
  if p_ip is null or length(p_ip) < 16 then return true; end if;
  select count(*) into n from public.anon_ip_scans where ip_hash = p_ip and created_at > now() - interval '30 days';
  if n >= p_max then return false; end if;
  insert into public.anon_ip_scans (ip_hash, user_id) values (p_ip, auth.uid());
  return true;
end $$;
revoke all on function public.velto_anon_gate(text, int) from public, anon;
grant execute on function public.velto_anon_gate(text, int) to authenticated;

-- 5) Questionnaire après un scan : ce qui a plu, ce qui bloque avant de payer
create table if not exists public.scan_feedback (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  is_guest     boolean not null default false,        -- vrai si envoyé avant la création du compte
  scan_number  int,                                   -- 1, 2 ou 3 : numéro de l'analyse gratuite
  kind         text check (kind in ('analyse','recherche')),
  rating       int  check (rating between 1 and 5),   -- utilité perçue
  liked        text[] not null default '{}',          -- ce qui a plu
  blockers     text[] not null default '{}',          -- ce qui bloque avant de payer
  comment      text check (char_length(comment) <= 600),
  created_at   timestamptz not null default now()
);
create index if not exists scan_feedback_created_idx on public.scan_feedback (created_at desc);
alter table public.scan_feedback enable row level security;
drop policy if exists "fb_insert_own" on public.scan_feedback;
drop policy if exists "fb_select_own" on public.scan_feedback;
create policy "fb_insert_own" on public.scan_feedback for insert with check (auth.uid() = user_id);
create policy "fb_select_own" on public.scan_feedback for select using (auth.uid() = user_id);
-- (tu lis les réponses de tous depuis le Table Editor ou la vue ci-dessous : le service_role contourne la sécurité)

-- 6) Vue de synthèse : qu'est-ce qui bloque le plus ? (Table Editor → feedback_summary)
create or replace view public.feedback_summary as
  select 'bloque' as type, b as reponse, count(*) as nb from public.scan_feedback, unnest(blockers) b group by b
  union all
  select 'aime',   l,                     count(*)        from public.scan_feedback, unnest(liked) l   group by l
  order by type, nb desc;
revoke all on public.feedback_summary from anon, authenticated;

-- 7) (facultatif) Nettoyage des invités abandonnés depuis 60 jours, sans analyse restante utile.
--    Les invités n'ont jamais payé (le paiement exige un compte), donc rien de facturé n'est supprimé.
--   select cron.schedule('velto-clean-guests', '0 4 * * 0',
--     $$delete from auth.users where is_anonymous and created_at < now() - interval '60 days'$$);

-- Vérifications rapides :
--   select count(*) from auth.users where is_anonymous;
--   select * from public.feedback_summary;

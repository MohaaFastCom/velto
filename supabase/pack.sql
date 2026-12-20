-- VELTO · Pack Particulier (10 crédits, paiement unique) — à exécuter dans Supabase → SQL Editor, après plans.sql.
-- Les crédits achetés s'ajoutent à `profiles.scans_remaining` (le compteur déjà débité par consume_scan) : pas de nouveau champ côté application.

-- 1) Journal des achats : une ligne par session Stripe. Empêche de créditer deux fois si Stripe rejoue le webhook.
create table if not exists public.credit_grants (
  session_id text primary key,
  user_id    uuid not null,
  credits    int  not null,
  created_at timestamptz not null default now()
);
alter table public.credit_grants enable row level security; -- aucune politique : accessible uniquement avec la clé service_role

-- 2) Ajoute des crédits : utilisateur trouvé par son id (client_reference_id), sinon par son email. Retourne 'ok', 'duplicate' ou 'not_found'.
create or replace function public.velto_grant_credits(p_session text, p_user uuid, p_email text, p_n int)
returns text language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_n is null or p_n <= 0 then return 'not_found'; end if;
  if p_user is not null then select id into v_id from public.profiles where id = p_user; end if;
  if v_id is null and p_email is not null then select id into v_id from public.profiles where lower(email) = lower(p_email) limit 1; end if;
  if v_id is null then return 'not_found'; end if;
  insert into public.credit_grants(session_id, user_id, credits) values (p_session, v_id, p_n) on conflict (session_id) do nothing;
  if not found then return 'duplicate'; end if;
  update public.profiles set scans_remaining = coalesce(scans_remaining, 0) + p_n where id = v_id; -- incrément : le solde restant n'est jamais écrasé
  return 'ok';
end $$;
revoke all on function public.velto_grant_credits(text, uuid, text, int) from public, anon, authenticated;

-- 3) Les remises à zéro mensuelles ne doivent plus effacer des crédits achetés : on ne fait que remonter jusqu'au quota (jamais descendre).
create or replace function public.velto_refill_monthly()
returns void language sql security definer set search_path = public as $$
  update public.profiles set scans_remaining = greatest(coalesce(scans_remaining, 0), 30)  where plan = 'acheteur' and coalesce(is_pro, false) = false;
  update public.profiles set scans_remaining = greatest(coalesce(scans_remaining, 0), 150) where plan = 'pro'      and coalesce(is_pro, false) = false;
$$;
revoke all on function public.velto_refill_monthly() from public, anon, authenticated;

create or replace function public.velto_activate(p_user uuid, p_plan text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.profiles
     set plan = p_plan,
         is_pro = false,
         scans_remaining = case p_plan when 'acheteur' then greatest(coalesce(scans_remaining, 0), 30) when 'pro' then greatest(coalesce(scans_remaining, 0), 150) else scans_remaining end
   where id = p_user;
end $$;
revoke all on function public.velto_activate(uuid, text) from public, anon, authenticated;

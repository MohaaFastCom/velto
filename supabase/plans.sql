-- VELTO · formules et crédits (à exécuter dans Supabase → SQL Editor, après dossiers.sql si utilisé).
-- Principe : le front lit `profiles.plan` et `profiles.scans_remaining`. La RPC `consume_scan` (déjà en place) débite 1 crédit
-- à chaque analyse ou recherche. Les quotas se règlent en changeant seulement `scans_remaining`.
--   Découverte    : plan = 'decouverte', scans_remaining = 3 (à l'inscription)
--   Acheteur      : plan = 'acheteur',   scans_remaining = 30  par mois
--   Revendeur Pro : plan = 'pro',        scans_remaining = 150 par mois  (is_pro reste FALSE : is_pro = illimité, ne plus l'utiliser)

-- Activer une formule après un paiement Stripe (le client_reference_id du lien de paiement est l'id du compte Supabase).
create or replace function public.velto_activate(p_user uuid, p_plan text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.profiles
     set plan = p_plan,
         is_pro = false,
         scans_remaining = case p_plan when 'acheteur' then 30 when 'pro' then 150 else scans_remaining end
   where id = p_user;
end $$;
revoke all on function public.velto_activate(uuid, text) from public, anon, authenticated; -- réservé au service_role / SQL Editor

-- Renouvellement mensuel des crédits (à appeler chaque mois, ex. via pg_cron ou un webhook Stripe `invoice.paid`).
create or replace function public.velto_refill_monthly()
returns void language sql security definer set search_path = public as $$
  update public.profiles set scans_remaining = 30  where plan = 'acheteur' and coalesce(is_pro, false) = false;
  update public.profiles set scans_remaining = 150 where plan = 'pro'      and coalesce(is_pro, false) = false;
$$;
revoke all on function public.velto_refill_monthly() from public, anon, authenticated;

-- Exemples :
--   select public.velto_activate('00000000-0000-0000-0000-000000000000', 'pro');
--   select cron.schedule('velto-refill', '0 3 1 * *', $$select public.velto_refill_monthly()$$);  -- si pg_cron est activé

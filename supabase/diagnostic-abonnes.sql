-- Qui sont les 5 « abonnés » ? À lancer dans Supabase → SQL Editor (affiche aussi les emails : ne partage pas le résultat).
select id, email, plan, billing, scans_remaining, stripe_customer_id
from public.profiles
where plan in ('acheteur', 'pro')
order by stripe_customer_id nulls first;
-- stripe_customer_id vide  = plan mis à la main ou en test, jamais payé via Stripe.
-- stripe_customer_id « cus_… » = passé par le webhook Stripe (peut venir du mode TEST de Stripe).

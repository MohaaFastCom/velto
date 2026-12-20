-- VELTO · tableau de bord admin (à lancer UNE FOIS dans Supabase → SQL Editor). Peut être relancé sans risque.

-- 1) Liste blanche des admins
create table if not exists public.admin_emails (email text primary key);
alter table public.admin_emails enable row level security; -- aucune politique : illisible depuis le navigateur
insert into public.admin_emails (email) values ('mohaamr20091@gmail.com') on conflict do nothing;

-- 2) is_admin() : compte réel, e-mail CONFIRMÉ, présent dans la liste blanche (lu dans auth.users, pas dans le jeton)
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public, auth as $$
  select exists (
    select 1 from auth.users u join public.admin_emails a on lower(a.email) = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false)
  );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 3) Événements du site (vues, analyses, ouverture du paiement, paiements Stripe)
create table if not exists public.analytics_events (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  visitor_id   text not null check (char_length(visitor_id) between 8 and 64),
  event        text not null check (event in ('page_view','scan','checkout_open','payment')),
  path         text check (char_length(path) <= 200),
  source       text check (char_length(source) <= 40),
  user_id      uuid default auth.uid(),
  amount_cents int,
  ref          text,
  meta         jsonb
);
create index if not exists analytics_events_ev_idx on public.analytics_events (event, created_at desc);
create unique index if not exists analytics_events_ref_uq on public.analytics_events (event, ref); -- un paiement Stripe = une seule ligne
alter table public.analytics_events enable row level security;
drop policy if exists "ev_insert" on public.analytics_events;
drop policy if exists "ev_select_admin" on public.analytics_events;
-- Les visiteurs peuvent seulement AJOUTER des événements simples. Jamais de paiement (écrit par le webhook, clé service).
create policy "ev_insert" on public.analytics_events for insert to anon, authenticated
  with check (event <> 'payment' and amount_cents is null and ref is null and (user_id is null or user_id = auth.uid()));
create policy "ev_select_admin" on public.analytics_events for select to authenticated using (public.is_admin());
-- pas de politique update / delete : impossible depuis le navigateur

-- 4) Tes vues de vidéos (TikTok, YouTube, Instagram…) saisies à la main depuis le dashboard
create table if not exists public.creator_stats (
  id         bigint generated always as identity primary key,
  day        date not null default current_date,
  platform   text not null check (platform in ('tiktok','youtube','instagram','autre')),
  posts      int not null default 0 check (posts >= 0),
  views      bigint not null default 0 check (views >= 0),
  created_at timestamptz not null default now()
);
create index if not exists creator_stats_day_idx on public.creator_stats (day desc);
alter table public.creator_stats enable row level security;
drop policy if exists "cs_admin" on public.creator_stats;
create policy "cs_admin" on public.creator_stats for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 5) Une seule requête renvoie tout le dashboard. Refuse tout le monde sauf l'admin.
create or replace function public.admin_overview(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare t0 timestamptz; t1 timestamptz; r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_to < p_from or p_to - p_from > 400 then raise exception 'bad range'; end if;
  t0 := p_from::timestamp at time zone 'Europe/Paris';
  t1 := (p_to + 1)::timestamp at time zone 'Europe/Paris';
  select jsonb_build_object(
    'creas', (select jsonb_build_object('views', coalesce(sum(views), 0), 'posts', coalesce(sum(posts), 0))
              from public.creator_stats where day between p_from and p_to),
    'visitors', (select count(distinct visitor_id) from public.analytics_events where event = 'page_view' and created_at >= t0 and created_at < t1),
    'analysed', (select count(distinct coalesce(user_id::text, visitor_id)) from public.analytics_events where event = 'scan' and created_at >= t0 and created_at < t1),
    'signups',  (select count(*) from auth.users where not coalesce(is_anonymous, false) and email_confirmed_at >= t0 and email_confirmed_at < t1),
    'active7',  (select count(*) from auth.users where not coalesce(is_anonymous, false) and last_sign_in_at > now() - interval '7 days'),
    'checkout', (select count(distinct coalesce(user_id::text, visitor_id)) from public.analytics_events where event = 'checkout_open' and created_at >= t0 and created_at < t1),
    'payments', (select jsonb_build_object('n', count(*), 'cents', coalesce(sum(amount_cents), 0)) from public.analytics_events where event = 'payment' and created_at >= t0 and created_at < t1),
    'subs',     (select jsonb_build_object('n', count(*), 'mrr_cents', coalesce(round(sum(
                   case plan when 'acheteur' then case billing when 'year' then 19900 / 12.0 else 1990 end
                             when 'pro'      then case billing when 'year' then 69900 / 12.0 else 6990 end
                             else 0 end)), 0))
                 from public.profiles where plan in ('acheteur', 'pro') and stripe_customer_id is not null),
    'sources',  (select coalesce(jsonb_agg(jsonb_build_object('source', s, 'n', n) order by n desc), '[]'::jsonb)
                 from (select coalesce(source, 'direct') s, count(distinct visitor_id) n from public.analytics_events
                       where event = 'page_view' and created_at >= t0 and created_at < t1 group by 1 order by 2 desc limit 8) x),
    'daily',    (select jsonb_agg(jsonb_build_object('day', d::date,
                   'signups',  (select count(*) from auth.users u where not coalesce(u.is_anonymous, false)
                                  and u.email_confirmed_at >= t0 and u.email_confirmed_at < t1 and (u.email_confirmed_at at time zone 'Europe/Paris')::date = d::date),
                   'visitors', (select count(distinct e.visitor_id) from public.analytics_events e
                                  where e.event = 'page_view' and e.created_at >= t0 and e.created_at < t1 and (e.created_at at time zone 'Europe/Paris')::date = d::date)
                 ) order by d)
                 from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_overview(date, date) from public, anon;
grant execute on function public.admin_overview(date, date) to authenticated;

-- Vérifications :
--   select public.is_admin();   -- (depuis l'appli, connecté) true seulement pour ton e-mail
--   select * from public.admin_emails;

-- BéninArtclip — schéma Supabase, RLS et RPC sécurisées.
-- À exécuter dans le SQL Editor du projet Supabase.

create extension if not exists pgcrypto;

/* --------------------------------------------------------------- tables */

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Compatibilité avec une table `admins` déjà présente dans la base.
do $$
begin
  alter table public.admins add column if not exists user_id uuid;
end $$;

create unique index if not exists admins_user_id_key
  on public.admins (user_id);

create table if not exists public.clippers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  created_at timestamptz not null default now()
);

create table if not exists public.payinfo (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pay text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.campaigns (
  id text primary key,
  title text not null,
  sub text not null default '',
  "desc" text not null default '',
  link text not null default '',
  img text not null default '',
  rate numeric(12, 2) not null check (rate > 0),
  budget numeric(14, 2) not null check (budget > 0),
  "end" date,
  boost boolean not null default false,
  status text not null default 'active' check (status in ('active', 'closed')),
  created_at bigint not null
);

create table if not exists public.submissions (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  camp_id text not null references public.campaigns (id) on delete restrict,
  url text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at bigint not null
);

-- Un lien refusé peut être redéposé ; un lien en attente/validé reste unique.
create unique index if not exists submissions_active_url
  on public.submissions (lower(url))
  where status <> 'rejected';

create table if not exists public.clips (
  id text primary key references public.submissions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  camp_id text not null references public.campaigns (id) on delete restrict,
  url text not null,
  views bigint not null default 0 check (views >= 0),
  created_at bigint not null
);

create index if not exists clips_user_idx on public.clips (user_id);
create index if not exists clips_camp_idx on public.clips (camp_id);

create table if not exists public.payouts (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  created_at bigint not null
);

create index if not exists payouts_user_idx on public.payouts (user_id);

/* ----------------------------------------------------------- fonctions */

-- SECURITY DEFINER : lit admins sans récursion RLS.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.am_i_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin();
$$;

-- Validation d'un dépôt : crée le clip et marque le dépôt comme validé.
create or replace function public.approve_submission(p_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.submissions%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l’admin';
  end if;

  select * into s from public.submissions where id = p_id for update;
  if not found then
    raise exception 'Dépôt introuvable';
  end if;
  if s.status <> 'pending' then
    raise exception 'Ce dépôt n’est plus en attente';
  end if;

  insert into public.clips (id, user_id, camp_id, url, views, created_at)
  values (s.id, s.user_id, s.camp_id, s.url, 0, (extract(epoch from now()) * 1000)::bigint)
  on conflict (id) do nothing;

  update public.submissions set status = 'approved' where id = p_id;
end;
$$;

-- Mise à jour des vues : le budget est vérifié dans la même transaction.
create or replace function public.set_clip_views(p_id text, p_views bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.clips%rowtype;
  camp public.campaigns%rowtype;
  spent numeric;
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l’admin';
  end if;
  if p_views is null or p_views < 0 then
    raise exception 'Nombre de vues invalide';
  end if;

  select * into c from public.clips where id = p_id for update;
  if not found then
    raise exception 'Clip introuvable';
  end if;
  select * into camp from public.campaigns where id = c.camp_id for update;
  if not found then
    raise exception 'Campagne introuvable';
  end if;

  -- Verrouille tous les clips de la campagne pour éviter les courses croisées.
  perform 1 from public.clips where camp_id = c.camp_id for update;

  update public.clips set views = p_views where id = p_id;

  select coalesce(sum(cl.views::numeric / 1000 * ca.rate), 0)
    into spent
  from public.clips cl
  join public.campaigns ca on ca.id = cl.camp_id
  where cl.camp_id = c.camp_id;

  if camp.budget > 0 and spent > camp.budget then
    raise exception 'Cette valeur dépasserait le budget de la campagne';
  end if;
end;
$$;

-- Retrait d'un clip : remet le dépôt en « refusé ».
create or replace function public.delete_clip(p_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l’admin';
  end if;
  delete from public.clips where id = p_id;
  update public.submissions set status = 'rejected' where id = p_id;
end;
$$;

-- Paiement : le solde est recalculé et vérifié côté serveur.
create or replace function public.record_payout(p_user uuid, p_amount numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  earned numeric;
  paid numeric;
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l’admin';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Montant invalide';
  end if;

  perform 1 from public.payouts where user_id = p_user for update;

  select coalesce(sum(cl.views::numeric / 1000 * ca.rate), 0)
    into earned
  from public.clips cl
  join public.campaigns ca on ca.id = cl.camp_id
  where cl.user_id = p_user;

  select coalesce(sum(amount), 0) into paid
  from public.payouts
  where user_id = p_user;

  if p_amount > earned - paid then
    raise exception 'Solde insuffisant pour ce clippeur';
  end if;

  insert into public.payouts (id, user_id, amount, created_at)
  values (
    extract(epoch from now())::text || '_' || gen_random_uuid()::text,
    p_user,
    p_amount,
    (extract(epoch from now()) * 1000)::bigint
  );
end;
$$;

-- Exécution : authenticated uniquement (jamais anon).
revoke all on function public.is_admin() from public, anon;
revoke all on function public.am_i_admin() from public, anon;
revoke all on function public.approve_submission(text) from public, anon;
revoke all on function public.set_clip_views(text, bigint) from public, anon;
revoke all on function public.delete_clip(text) from public, anon;
revoke all on function public.record_payout(uuid, numeric) from public, anon;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.am_i_admin() to authenticated;
grant execute on function public.approve_submission(text) to authenticated;
grant execute on function public.set_clip_views(text, bigint) to authenticated;
grant execute on function public.delete_clip(text) to authenticated;
grant execute on function public.record_payout(uuid, numeric) to authenticated;

/* ------------------------------------------------------------------ RLS */

alter table public.admins enable row level security;
alter table public.clippers enable row level security;
alter table public.payinfo enable row level security;
alter table public.campaigns enable row level security;
alter table public.submissions enable row level security;
alter table public.clips enable row level security;
alter table public.payouts enable row level security;

-- admins : aucune policy -> inaccessible en direct, uniquement via is_admin().

drop policy if exists "clippers_read" on public.clippers;
create policy "clippers_read" on public.clippers
  for select using (true);

drop policy if exists "clippers_own" on public.clippers;
create policy "clippers_own" on public.clippers
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "payinfo_own_or_admin" on public.payinfo;
create policy "payinfo_own_or_admin" on public.payinfo
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "payinfo_own_write" on public.payinfo;
create policy "payinfo_own_write" on public.payinfo
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "campaigns_read" on public.campaigns;
create policy "campaigns_read" on public.campaigns
  for select using (true);

drop policy if exists "campaigns_admin_write" on public.campaigns;
create policy "campaigns_admin_write" on public.campaigns
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "submissions_read" on public.submissions;
create policy "submissions_read" on public.submissions
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "submissions_insert" on public.submissions;
create policy "submissions_insert" on public.submissions
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');

drop policy if exists "submissions_admin_write" on public.submissions;
create policy "submissions_admin_write" on public.submissions
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "clips_read" on public.clips;
create policy "clips_read" on public.clips
  for select using (true);

drop policy if exists "clips_admin_write" on public.clips;
create policy "clips_admin_write" on public.clips
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "payouts_read" on public.payouts;
create policy "payouts_read" on public.payouts
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Aucune policy d'écriture sur payouts : uniquement via record_payout().

/* ------------------------------------------------------------- storage */

insert into storage.buckets (id, name, public)
values ('campaigns', 'campaigns', true)
on conflict (id) do update set public = true;

drop policy if exists "campaign_images_read" on storage.objects;
create policy "campaign_images_read" on storage.objects
  for select using (bucket_id = 'campaigns');

drop policy if exists "campaign_images_admin_insert" on storage.objects;
create policy "campaign_images_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'campaigns' and public.is_admin());

/* ------------------------------------------------------------ realtime */

do $$
declare
  t text;
begin
  foreach t in array array['campaigns', 'clips', 'submissions', 'clippers', 'payouts', 'payinfo'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;

/* ---------------------------------------------------------- migration */
-- Base existante : exécute supabase/migrate_from_docs.sql juste après ce
-- fichier. Il copie les données de l'ancienne table `docs` vers les nouvelles
-- tables sans rien supprimer, puis affiche un décompte de contrôle.
--
-- Puis exécute supabase/admin_audit.sql pour activer :
--   - l'historique de modération (reviewed_by / reviewed_at / review_note) ;
--   - l'audit des paiements (admin_id) ;
--   - le journal d'administration (admin_log).

-- BéninArtclip — audit admin, historique de modération et traçabilité des paiements.
-- À exécuter APRÈS supabase/schema.sql dans le SQL Editor Supabase.
-- Non destructif : ajoute des colonnes, une table de journal et remplace les RPC.

begin;

/* ------------------------------------------------ colonnes d'audit existantes */

alter table public.submissions
  add column if not exists reviewed_by uuid references auth.users (id) on delete set null;
alter table public.submissions
  add column if not exists reviewed_at timestamptz;
alter table public.submissions
  add column if not exists review_note text not null default '';

alter table public.payouts
  add column if not exists admin_id uuid references auth.users (id) on delete set null;
alter table public.payouts
  add column if not exists note text not null default '';

/* ------------------------------------------------------- journal d'administration */

create table if not exists public.admin_log (
  id text primary key,
  actor uuid references auth.users (id) on delete set null,
  action text not null,
  target text not null default '',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_log_created_idx
  on public.admin_log (created_at desc);

alter table public.admin_log enable row level security;

drop policy if exists "admin_log_read" on public.admin_log;
create policy "admin_log_read" on public.admin_log
  for select to authenticated
  using (public.is_admin());

revoke all on public.admin_log from public, anon;
grant select on public.admin_log to authenticated;

/* -------------------------------------------------------------- helpers admin */

create or replace function public.log_admin_action(
  p_action text,
  p_target text,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l’admin';
  end if;

  insert into public.admin_log (id, actor, action, target, details, created_at)
  values (
    extract(epoch from now())::text || '_' || gen_random_uuid()::text,
    auth.uid(),
    p_action,
    coalesce(p_target, ''),
    coalesce(p_details, '{}'::jsonb),
    now()
  );
end;
$$;

revoke all on function public.log_admin_action(text, text, jsonb)
  from public, anon, authenticated;

/* ------------------------------------------------------ validation d'un dépôt */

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
  values (
    s.id,
    s.user_id,
    s.camp_id,
    s.url,
    0,
    (extract(epoch from now()) * 1000)::bigint
  )
  on conflict (id) do nothing;

  update public.submissions
  set status = 'approved',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      review_note = ''
  where id = p_id;

  perform public.log_admin_action(
    'submission_approved',
    p_id,
    jsonb_build_object('user_id', s.user_id, 'campaign_id', s.camp_id)
  );
end;
$$;

/* ---------------------------------------------------------- refus d'un dépôt */

create or replace function public.reject_submission(
  p_id text,
  p_reason text default ''
)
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

  update public.submissions
  set status = 'rejected',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      review_note = coalesce(p_reason, '')
  where id = p_id;

  delete from public.clips where id = p_id;

  perform public.log_admin_action(
    'submission_rejected',
    p_id,
    jsonb_build_object(
      'user_id', s.user_id,
      'campaign_id', s.camp_id,
      'reason', coalesce(p_reason, '')
    )
  );
end;
$$;

/* ---------------------------------------------------------- mise à jour des vues */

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

  perform public.log_admin_action(
    'clip_views_changed',
    p_id,
    jsonb_build_object(
      'user_id', c.user_id,
      'campaign_id', c.camp_id,
      'old_views', c.views,
      'new_views', p_views
    )
  );
end;
$$;

/* ------------------------------------------------------------- retrait d'un clip */

create or replace function public.delete_clip(p_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.clips%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l’admin';
  end if;

  select * into c from public.clips where id = p_id for update;
  if not found then
    raise exception 'Clip introuvable';
  end if;

  delete from public.clips where id = p_id;

  update public.submissions
  set status = 'rejected',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      review_note = coalesce(nullif(review_note, ''), 'Clip retiré par l’admin')
  where id = p_id;

  perform public.log_admin_action(
    'clip_removed',
    p_id,
    jsonb_build_object(
      'user_id', c.user_id,
      'campaign_id', c.camp_id,
      'old_views', c.views
    )
  );
end;
$$;

/* --------------------------------------------------------------- paiement */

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

  insert into public.payouts (id, user_id, amount, admin_id, note, created_at)
  values (
    extract(epoch from now())::text || '_' || gen_random_uuid()::text,
    p_user,
    p_amount,
    auth.uid(),
    '',
    (extract(epoch from now()) * 1000)::bigint
  );

  perform public.log_admin_action(
    'payout_recorded',
    p_user::text,
    jsonb_build_object('amount', p_amount)
  );
end;
$$;

/* --------------------------------------------------------------- droits RPC */

revoke all on function public.approve_submission(text) from public, anon;
revoke all on function public.reject_submission(text, text) from public, anon;
revoke all on function public.set_clip_views(text, bigint) from public, anon;
revoke all on function public.delete_clip(text) from public, anon;
revoke all on function public.record_payout(uuid, numeric) from public, anon;

grant execute on function public.approve_submission(text) to authenticated;
grant execute on function public.reject_submission(text, text) to authenticated;
grant execute on function public.set_clip_views(text, bigint) to authenticated;
grant execute on function public.delete_clip(text) to authenticated;
grant execute on function public.record_payout(uuid, numeric) to authenticated;

-- Les décisions passent uniquement par les RPC pour garantir l'audit.
drop policy if exists "submissions_admin_write" on public.submissions;

/* ---------------------------------------------------------------- realtime */

do $$
begin
  begin
    alter publication supabase_realtime add table public.admin_log;
  exception when duplicate_object then
    null;
  end;
end $$;

commit;

select 'Migration audit admin appliquée.' as resultat;

-- BéninArtclip — migration depuis l'ancienne table générique `docs`.
-- À exécuter APRÈS `schema.sql`, dans le même SQL Editor Supabase.
-- Le script est non destructif : il copie, il ne supprime rien.
-- Si ta table source a un autre nom, remplace `public.docs` ci-dessous.

begin;

/* ------------------------------------------------------------- campagnes */

with src as (
  select
    d.id,
    d.data,
    case
      when d.data->>'rate' ~ '^[0-9]+(\.[0-9]+)?$' then (d.data->>'rate')::numeric
      else 1
    end as rate,
    case
      when d.data->>'budget' ~ '^[0-9]+(\.[0-9]+)?$' then (d.data->>'budget')::numeric
      else 1
    end as budget,
    case
      when d.data->>'end' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then (d.data->>'end')::date
      else null
    end as end_date,
    case
      when d.data->>'at' ~ '^[0-9]+$' then (d.data->>'at')::bigint
      else (extract(epoch from now()) * 1000)::bigint
    end as created_at
  from public.docs d
  where d.coll = 'campaigns'
)
insert into public.campaigns (
  id, title, sub, "desc", link, img, rate, budget, "end", boost, status, created_at
)
select
  s.id,
  left(coalesce(s.data->>'title', '(sans titre)'), 120),
  coalesce(s.data->>'sub', ''),
  coalesce(s.data->>'desc', ''),
  coalesce(s.data->>'link', ''),
  coalesce(s.data->>'img', ''),
  greatest(s.rate, 0.01),
  greatest(s.budget, 1),
  s.end_date,
  coalesce((s.data->>'boost')::boolean, false),
  case when s.data->>'status' = 'closed' then 'closed' else 'active' end,
  s.created_at
from src s
where not exists (select 1 from public.campaigns c where c.id = s.id);

/* ------------------------------------------------------------- clippeurs */

insert into public.clippers (user_id, name, created_at)
select
  d.id::uuid,
  left(coalesce(nullif(d.data->>'name', ''), 'Clippeur'), 30),
  now()
from public.docs d
where d.coll = 'clippers'
  and d.id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and exists (select 1 from auth.users u where u.id = d.id::uuid)
  and not exists (
    select 1 from public.clippers c where c.user_id = d.id::uuid
  );

/* --------------------------------------------------------------- payinfo */

insert into public.payinfo (user_id, pay, updated_at)
select
  d.id::uuid,
  coalesce(d.data->>'pay', ''),
  now()
from public.docs d
where d.coll = 'payinfo'
  and d.id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and exists (select 1 from auth.users u where u.id = d.id::uuid)
  and not exists (
    select 1 from public.payinfo p where p.user_id = d.id::uuid
  );

/* ------------------------------------------------------------ dépôts clips */

with src as (
  select
    d.id,
    case
      when d.data->>'userId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then (d.data->>'userId')::uuid
      else null
    end as user_id,
    d.data->>'campId' as camp_id,
    d.data->>'url' as url,
    coalesce(d.data->>'status', 'pending') as status,
    case
      when d.data->>'at' ~ '^[0-9]+$' then (d.data->>'at')::bigint
      else 0
    end as created_at
  from public.docs d
  where d.coll = 'submissions'
), ranked as (
  select
    s.*,
    row_number() over (
      partition by lower(s.url), (s.status <> 'rejected')
      order by s.created_at, s.id
    ) as rn
  from src s
  where s.user_id is not null
    and s.url is not null
    and s.status in ('pending', 'approved', 'rejected')
    and exists (select 1 from auth.users u where u.id = s.user_id)
    and exists (select 1 from public.campaigns c where c.id = s.camp_id)
)
insert into public.submissions (id, user_id, camp_id, url, status, created_at)
select
  r.id,
  r.user_id,
  r.camp_id,
  r.url,
  case when r.status <> 'rejected' and r.rn > 1 then 'rejected' else r.status end,
  case when r.created_at > 0 then r.created_at else (extract(epoch from now()) * 1000)::bigint end
from ranked r
where not exists (
  select 1 from public.submissions s where s.id = r.id
);

/* --------------------------------------------------------------- clips ok */

with src as (
  select
    d.id,
    case
      when d.data->>'userId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then (d.data->>'userId')::uuid
      else null
    end as user_id,
    d.data->>'campId' as camp_id,
    d.data->>'url' as url,
    case
      when d.data->>'views' ~ '^[0-9]+$' then (d.data->>'views')::bigint
      else 0
    end as views,
    case
      when d.data->>'at' ~ '^[0-9]+$' then (d.data->>'at')::bigint
      else 0
    end as created_at
  from public.docs d
  where d.coll = 'clips'
)
insert into public.clips (id, user_id, camp_id, url, views, created_at)
select
  s.id,
  s.user_id,
  s.camp_id,
  coalesce(s.url, ''),
  greatest(s.views, 0),
  case when s.created_at > 0 then s.created_at else (extract(epoch from now()) * 1000)::bigint end
from src s
where s.user_id is not null
  and exists (select 1 from auth.users u where u.id = s.user_id)
  and exists (select 1 from public.campaigns c where c.id = s.camp_id)
  and exists (select 1 from public.submissions sub where sub.id = s.id)
  and not exists (select 1 from public.clips c where c.id = s.id);

/* -------------------------------------------------------------- paiements */

with src as (
  select
    d.id,
    case
      when d.data->>'userId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then (d.data->>'userId')::uuid
      else null
    end as user_id,
    case
      when d.data->>'amount' ~ '^[0-9]+(\.[0-9]+)?$' then (d.data->>'amount')::numeric
      else null
    end as amount,
    case
      when d.data->>'at' ~ '^[0-9]+$' then (d.data->>'at')::bigint
      else 0
    end as created_at
  from public.docs d
  where d.coll = 'payouts'
)
insert into public.payouts (id, user_id, amount, created_at)
select
  s.id,
  s.user_id,
  s.amount,
  case when s.created_at > 0 then s.created_at else (extract(epoch from now()) * 1000)::bigint end
from src s
where s.user_id is not null
  and s.amount is not null
  and s.amount > 0
  and exists (select 1 from auth.users u where u.id = s.user_id)
  and not exists (select 1 from public.payouts p where p.id = s.id);

/* ----------------------------------------------------------------- admins */

insert into public.admins (user_id)
select d.id::uuid
from public.docs d
where d.coll = 'admins'
  and d.id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and exists (select 1 from auth.users u where u.id = d.id::uuid)
on conflict (user_id) do nothing;

commit;

/* --------------------------------------------------------------- contrôle */

select 'campaigns' as table_name, count(*) as lignes from public.campaigns
union all select 'submissions', count(*) from public.submissions
union all select 'clips', count(*) from public.clips
union all select 'clippers', count(*) from public.clippers
union all select 'payinfo', count(*) from public.payinfo
union all select 'payouts', count(*) from public.payouts
union all select 'admins', count(*) from public.admins
union all select 'docs (source, non supprimée)', count(*) from public.docs;

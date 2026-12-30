-- Q'Há: pesquisa, filtros e agrupamento de sessões

create extension if not exists unaccent with schema extensions;

-- Minúsculas e sem acentos
create function public.f_norm(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, '')))
$$;
grant execute on function public.f_norm(text) to anon, authenticated, service_role;

alter table public.events
  add column title_norm text generated always as (
    public.f_norm(title_pt || ' ' || coalesce(title_en, ''))) stored,
  add column place_norm text generated always as (
    public.f_norm(coalesce(venue_name, '') || ' ' || coalesce(address, '') || ' ' ||
                  coalesce(concelho, '') || ' ' || coalesce(distrito, ''))) stored,
  add column category_key text generated always as (
    coalesce(nullif(public.f_norm(category), ''), 'outro')) stored,
  -- Cinema agrupa por título; o resto por título e local
  add column group_key text generated always as (
    case when public.f_norm(category) = 'cinema'
      then 'cinema|' || regexp_replace(public.f_norm(title_pt), '[^a-z0-9]+', '', 'g')
      else regexp_replace(public.f_norm(title_pt), '[^a-z0-9]+', '', 'g') || '|' ||
           public.f_norm(coalesce(venue_name, address, concelho, ''))
    end) stored;

create index events_group_idx on public.events (group_key);

-- O nome de um organizador com eventos publicados passa a ser público
grant select (id, name) on public.organizers to anon;
create policy "nome de organizador com eventos publicados" on public.organizers
  for select to anon, authenticated
  using (exists (select 1 from public.events e
                 where e.organizer_id = organizers.id
                   and e.status = 'published' and e.hidden_at is null));

create function public.search_events(
  p_text       text        default null,  -- todas as palavras: nome, local ou organizador
  p_title      text        default null,
  p_place      text        default null,
  p_organizer  text        default null,
  p_include    text[]      default null,  -- só estas categorias
  p_exclude    text[]      default null,  -- menos estas categorias
  p_from       timestamptz default null,  -- por omissão: agora
  p_to         timestamptz default null,
  p_group      boolean     default true,  -- um resultado por grupo de sessões
  p_group_key  text        default null,  -- sessões de um grupo (com p_group = false)
  p_limit      int         default 20,
  p_offset     int         default 0
)
returns table (
  id uuid, title_pt text, title_en text, category text,
  starts_at timestamptz, ends_at timestamptz, time_known boolean,
  venue_name text, address text, concelho text, distrito text,
  latitude double precision, longitude double precision,
  image_url text, image_path text, price_min numeric, sold_out boolean,
  source text, source_url text, organizer_name text,
  group_key text, sessions bigint, venues bigint
)
language sql stable security invoker set search_path = '' as $$
  with args as (
    select
      coalesce(p_from, now()) as t_from,
      coalesce(p_to, 'infinity'::timestamptz) as t_to,
      -- % e _ escritos pelo utilizador são texto normal
      replace(replace(replace(public.f_norm(p_title), '\', '\\'), '%', '\%'), '_', '\_') as q_title,
      replace(replace(replace(public.f_norm(p_place), '\', '\\'), '%', '\%'), '_', '\_') as q_place,
      replace(replace(replace(public.f_norm(p_organizer), '\', '\\'), '%', '\%'), '_', '\_') as q_org,
      array(select w from regexp_split_to_table(public.f_norm(p_text), '\s+') w where w <> '') as words,
      array(select public.f_norm(c) from unnest(p_include) c) as inc,
      array(select public.f_norm(c) from unnest(p_exclude) c) as exc
  ),
  found as (
    select e.*, o.name as org_name,
      greatest(e.starts_at, a.t_from) as sort_at,
      -- Sem hora conhecida: vale até ao fim do dia em Lisboa
      case when e.time_known then coalesce(e.ends_at, e.starts_at)
        else (date_trunc('day', coalesce(e.ends_at, e.starts_at) at time zone 'Europe/Lisbon')
              + interval '1 day' - interval '1 second') at time zone 'Europe/Lisbon'
      end as until_at
    from args a
    cross join public.events e
    left join public.organizers o on o.id = e.organizer_id
    where e.status = 'published' and e.hidden_at is null
      and e.starts_at <= a.t_to
      and (a.q_title = '' or e.title_norm like '%' || a.q_title || '%')
      and (a.q_place = '' or e.place_norm like '%' || a.q_place || '%')
      and (a.q_org = '' or public.f_norm(o.name) like '%' || a.q_org || '%')
      and not exists (
        select 1 from unnest(a.words) w
        where strpos(e.title_norm || ' ' || e.place_norm || ' ' || public.f_norm(o.name), w) = 0)
      and (cardinality(a.inc) = 0 or e.category_key = any (a.inc))
      and not (e.category_key = any (a.exc))
      and (p_group_key is null or e.group_key = p_group_key)
  ),
  in_range as (
    select f.* from found f, args a where f.until_at >= a.t_from
  ),
  -- Contagens com funções de janela (um join aqui tornava a pesquisa lenta)
  ranked as (
    select r.*,
      row_number() over (partition by r.group_key order by r.sort_at, r.starts_at, r.id) as rn,
      count(*) over (partition by r.group_key) as n_sessions,
      min(r.price_min) over (partition by r.group_key) as min_price,
      dense_rank() over (partition by r.group_key order by r.venue_name) as venue_rank
    from in_range r
  ),
  counted as (
    select r.*, max(r.venue_rank) over (partition by r.group_key) as n_venues
    from ranked r
  )
  select r.id, r.title_pt, r.title_en, r.category_key,
    r.starts_at, r.ends_at, r.time_known,
    r.venue_name, r.address, r.concelho, r.distrito,
    r.latitude, r.longitude, r.image_url, r.image_path,
    case when p_group then r.min_price else r.price_min end, r.sold_out,
    r.source, r.source_url, r.org_name,
    r.group_key, r.n_sessions, r.n_venues
  from counted r
  where not p_group or r.rn = 1
  -- Primeiro o que começa antes; em empate, o mais curto
  order by r.sort_at, r.until_at, r.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

grant execute on function public.search_events(
  text, text, text, text, text[], text[], timestamptz, timestamptz, boolean, text, int, int)
  to anon, authenticated, service_role;

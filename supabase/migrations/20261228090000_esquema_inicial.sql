-- Q'Há: esquema inicial e regras de acesso (RLS)

create type public.event_status as enum ('draft', 'submitted', 'published', 'rejected');

-- Preferências e nome de cada utilizador
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  preferences  jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Quem pode submeter eventos. As linhas são criadas pela equipa.
create table public.organizers (
  id         uuid primary key references auth.users (id) on delete cascade,
  name       text not null,
  created_at timestamptz not null default now()
);

create table public.events (
  id             uuid primary key default gen_random_uuid(),
  organizer_id   uuid references public.organizers (id) on delete restrict,
  source         text not null default 'organizer'
                 check (source in ('organizer', 'no_cartaz', 'seed')),
  external_id    text,
  source_url     text,
  last_seen_at   timestamptz,
  hidden_at      timestamptz,
  title_pt       text not null check (length(trim(title_pt)) > 0),
  title_en       text,
  description_pt text,
  description_en text,
  category       text,
  venue_name     text,
  address        text,
  latitude       double precision check (latitude between -90 and 90),
  longitude      double precision check (longitude between -180 and 180),
  starts_at      timestamptz not null,
  ends_at        timestamptz check (ends_at >= starts_at),
  image_path     text,
  status         public.event_status not null default 'draft',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (source, external_id),
  -- Um organizador só submete com descrição em português
  check (source <> 'organizer' or status = 'draft'
         or length(trim(coalesce(description_pt, ''))) > 0)
);

create index events_status_starts_idx on public.events (status, starts_at);
create index events_organizer_idx on public.events (organizer_id);

create table public.event_documents (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events (id) on delete cascade,
  kind         text not null check (kind in ('license', 'other')),
  storage_path text not null unique,
  file_name    text not null,
  mime_type    text not null,
  size_bytes   bigint not null check (size_bytes > 0),
  created_at   timestamptz not null default now()
);

create index event_documents_event_idx on public.event_documents (event_id);

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();

-- Permissões explícitas para a Data API
revoke all on public.profiles, public.organizers, public.events, public.event_documents
  from anon, authenticated;

grant select on public.events to anon;
grant select, insert, update on public.profiles to authenticated;
grant select on public.organizers to authenticated;
grant select, insert, update, delete on public.events to authenticated;
grant select, insert, delete on public.event_documents to authenticated;
grant all on public.profiles, public.organizers, public.events, public.event_documents
  to service_role;

alter table public.profiles        enable row level security;
alter table public.organizers      enable row level security;
alter table public.events          enable row level security;
alter table public.event_documents enable row level security;

create policy "perfil proprio" on public.profiles
  for all to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "organizador ve o seu registo" on public.organizers
  for select to authenticated
  using (id = (select auth.uid()));

create policy "eventos publicados sao publicos" on public.events
  for select to anon, authenticated
  using (status = 'published' and hidden_at is null);

create policy "organizador ve os seus eventos" on public.events
  for select to authenticated
  using (organizer_id = (select auth.uid()));

create policy "organizador cria eventos" on public.events
  for insert to authenticated
  with check (
    organizer_id = (select auth.uid())
    and source = 'organizer' and external_id is null and hidden_at is null
    and status in ('draft', 'submitted')
  );

-- Editar um evento publicado obriga a submetê-lo de novo
create policy "organizador altera os seus eventos" on public.events
  for update to authenticated
  using (organizer_id = (select auth.uid()))
  with check (
    organizer_id = (select auth.uid())
    and source = 'organizer' and external_id is null and hidden_at is null
    and status in ('draft', 'submitted')
  );

create policy "organizador apaga rascunhos" on public.events
  for delete to authenticated
  using (organizer_id = (select auth.uid()) and status = 'draft');

create policy "organizador gere os seus documentos" on public.event_documents
  for all to authenticated
  using (exists (select 1 from public.events e
                 where e.id = event_id and e.organizer_id = (select auth.uid())))
  with check (
    exists (select 1 from public.events e
            where e.id = event_id and e.organizer_id = (select auth.uid()))
    and storage_path like (select auth.uid())::text || '/' || event_id::text || '/%'
  );

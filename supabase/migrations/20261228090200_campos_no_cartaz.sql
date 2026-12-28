-- Q'Há: campos vindos do No Cartaz

alter table public.events
  add column image_url        text,     -- imagem externa (image_path: ficheiro no Storage)
  add column price_min        numeric(8,2) check (price_min >= 0),
  add column sold_out         boolean not null default false,
  add column tags             text[] not null default '{}',
  add column distrito         text,
  add column concelho         text,
  add column source_venue_id  text,
  add column pitch            text,
  add column relevance_score  smallint,
  add column time_known       boolean not null default true; -- false: só se sabe o dia

-- Um organizador não pode definir a sua própria relevância
alter table public.events
  add constraint events_relevance_not_organizer
  check (source <> 'organizer' or relevance_score is null);

create index events_distrito_idx on public.events (distrito, concelho);
create index events_category_idx on public.events (category);

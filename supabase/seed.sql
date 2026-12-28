-- Dados fictícios. As datas são relativas ao dia em que se corre o seed.
with hoje as (select (now() at time zone 'Europe/Lisbon')::date as d)
insert into public.events
  (source, external_id, title_pt, title_en, description_pt, category,
   venue_name, latitude, longitude, starts_at, status)
select 'seed', v.ext, v.pt, v.en, v.descricao, v.cat, v.local, v.lat, v.lon,
       (hoje.d + v.dias + v.hora) at time zone 'Europe/Lisbon', 'published'
from hoje, (values
  ('seed-1', 'Concerto de exemplo', 'Sample concert', 'Evento fictício para testes.',
   'música', 'Sala Exemplo A', 40.6405, -8.6538, 0, time '21:30'),
  ('seed-2', 'Feira de exemplo', 'Sample fair', 'Evento fictício para testes.',
   'feira', 'Praça Exemplo B', 40.6443, -8.6455, 1, time '10:00'),
  ('seed-3', 'Exposição de exemplo', null, 'Evento fictício sem título em inglês.',
   'exposição', 'Galeria Exemplo C', 40.6302, -8.6575, 5, time '15:00')
) as v(ext, pt, en, descricao, cat, local, lat, lon, dias, hora)
on conflict (source, external_id) do nothing;

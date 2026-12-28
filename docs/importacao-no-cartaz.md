# No Cartaz: correspondência com `public.events`

| JSON | Coluna | Regra |
|---|---|---|
| `id` | `external_id` | com `source = 'no_cartaz'` |
| `venue_id` | `source_venue_id` | |
| `title` | `title_pt` | rejeitar o evento se vazio |
| `description` | `description_pt` | opcional |
| `pitch` | `pitch` | opcional |
| `genre` | `category` | |
| `tags` | `tags` | lista vazia se faltar |
| `starts_at`, `ends_at` | iguais | ver Datas |
| `url` | `source_url` | |
| `image_url` | `image_url` | |
| `price_min` | `price_min` | vazio não significa gratuito |
| `sold_out` | `sold_out` | 0/1 para false/true |
| `venue_name`, `address` | `venue_name`, `address` | opcionais |
| `lat`, `lon` | `latitude`, `longitude` | sem ambos, não aparece no mapa |
| `distrito`, `concelho` | iguais | |
| `relevance_score` | `relevance_score` | opcional |

Ignorados: `notified`, `first_seen_at`, `venue_priority`, `capacity_tier`, `venue_is_source`.

Todos os importados ficam com `status = 'published'`.

## Datas
- Com fuso (`+00:00`): usar como vem.
- Sem fuso: interpretar em `Europe/Lisbon` (pressuposto a confirmar).
- `00:00:00` sem fuso e `23:59:59.997`: parecem marcar um dia sem hora; gravar
  `time_known = false` (pressuposto a confirmar).
- `ends_at` anterior a `starts_at`: gravar vazio, senão o lote falha.
- Há eventos que duram meses: "hoje" deve incluir os que já começaram e ainda não acabaram.

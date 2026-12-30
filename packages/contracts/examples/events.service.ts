// Exemplo para copiar para src/services/ de cada app. Só este ficheiro conhece o Supabase.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EventPage, EventSummary, SearchEventsQuery } from '@q-ha-events/qha-contracts';

type Row = Record<string, any>; // trocar pelos tipos gerados pelo Supabase quando existirem

const toSummary = (r: Row): EventSummary => ({
  id: r.id, title: r.title_pt, titleEn: r.title_en, category: r.category,
  startsAt: r.starts_at, endsAt: r.ends_at, timeKnown: r.time_known,
  venueName: r.venue_name, address: r.address, municipality: r.concelho, district: r.distrito,
  latitude: r.latitude, longitude: r.longitude,
  imageUrl: r.image_url, // eventos de organizadores usam image_path: a tratar no portal
  priceMin: r.price_min, soldOut: r.sold_out, source: r.source, sourceUrl: r.source_url,
  organizerName: r.organizer_name, groupKey: r.group_key, sessions: r.sessions, venues: r.venues,
});

export async function searchEvents(db: SupabaseClient, q: SearchEventsQuery = {}): Promise<EventPage> {
  const limit = q.limit ?? 20;
  const offset = q.offset ?? 0;
  const { data, error } = await db.rpc('search_events', {
    p_text: q.text, p_title: q.title, p_place: q.place, p_organizer: q.organizer,
    p_include: q.include, p_exclude: q.exclude, p_from: q.from, p_to: q.to,
    p_limit: limit, p_offset: offset,
  });
  if (error) throw { code: error.code, message: error.message };
  const rows = (data ?? []) as Row[];
  return { items: rows.map(toSummary), nextOffset: rows.length === limit ? offset + limit : null };
}

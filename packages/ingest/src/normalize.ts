import { z } from 'zod';

const clean = (s: string) => s.replaceAll('\u0000', '').trim();
// Campos opcionais: um valor estranho passa a null em vez de rejeitar o evento
const text = z.string().transform((s) => clean(s) || null).nullable().catch(null);
const num = (min: number, max: number) => z.number().min(min).max(max).nullable().catch(null);

const Event = z.object({
  id: z.string().min(1),
  title: z.string().transform(clean).pipe(z.string().min(1)),
  starts_at: z.string(),
  ends_at: text, venue_id: text, venue_name: text, address: text,
  description: text, pitch: text, genre: text, url: text, image_url: text,
  distrito: text, concelho: text,
  tags: z.array(z.string()).catch([]),
  price_min: num(0, 999999),
  sold_out: z.union([z.number(), z.boolean()]).catch(0),
  lat: num(-90, 90),
  lon: num(-180, 180),
  relevance_score: z.number().int().min(-32768).max(32767).nullable().catch(null),
});

const ISO = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:\d{2})?$/;

const lisbon = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Lisbon', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});

// Converte uma hora de Lisboa (sem fuso) para um instante UTC
function fromLisbon(local: string): Date {
  const wanted = Date.parse(local + 'Z');
  const offset = (t: number) => {
    const p = Object.fromEntries(lisbon.formatToParts(t).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000;
  };
  return new Date(wanted - offset(wanted - offset(wanted)));
}

export function parseDate(value: string): { iso: string; timeKnown: boolean } | null {
  const m = ISO.exec(value);
  if (!m) return null;
  const [, day, time, zone] = m;
  // Pressupostos: 23:59:59.997, ou 00:00 sem fuso, significam "dia sem hora"
  const timeKnown = !(time.startsWith('23:59:59.997') || (!zone && /^00:00(:00(\.0+)?)?$/.test(time)));
  const date = !timeKnown ? fromLisbon(`${day}T00:00:00`)
    : zone ? new Date(value) : fromLisbon(`${day}T${time}`);
  return Number.isNaN(date.getTime()) ? null : { iso: date.toISOString(), timeKnown };
}

export function toRow(input: unknown, seenAt: string) {
  const parsed = Event.safeParse(input);
  if (!parsed.success) return null;
  const e = parsed.data;
  const start = parseDate(e.starts_at);
  if (!start) return null;
  const end = e.ends_at ? parseDate(e.ends_at) : null;
  const hasCoords = e.lat !== null && e.lon !== null;
  return {
    source: 'no_cartaz',
    external_id: e.id,
    source_venue_id: e.venue_id,
    title_pt: e.title,
    description_pt: e.description,
    pitch: e.pitch,
    category: e.genre,
    tags: e.tags.map(clean).filter(Boolean),
    starts_at: start.iso,
    ends_at: end && end.iso >= start.iso ? end.iso : null,
    time_known: start.timeKnown,
    source_url: e.url,
    image_url: e.image_url,
    price_min: e.price_min,
    sold_out: Boolean(e.sold_out),
    venue_name: e.venue_name,
    address: e.address,
    latitude: hasCoords ? e.lat : null,
    longitude: hasCoords ? e.lon : null,
    distrito: e.distrito,
    concelho: e.concelho,
    relevance_score: e.relevance_score,
    last_seen_at: seenAt,
    hidden_at: null,
  };
}

export type Row = NonNullable<ReturnType<typeof toRow>>;

// Aceita uma lista, ou um objeto com uma única lista lá dentro
export function findList(json: unknown): unknown[] {
  if (Array.isArray(json)) return json;
  if (json && typeof json === 'object') {
    const lists = Object.values(json).filter(Array.isArray);
    if (lists.length === 1) return lists[0];
  }
  throw new Error('Formato do JSON não reconhecido: não encontrei a lista de eventos.');
}

export function normalize(json: unknown, seenAt: string) {
  const items = findList(json);
  const byId = new Map<string, Row>();
  let rejected = 0;
  for (const item of items) {
    const row = toRow(item, seenAt);
    if (row) byId.set(row.external_id, row);
    else rejected++;
  }
  return { total: items.length, rejected, rows: [...byId.values()] };
}

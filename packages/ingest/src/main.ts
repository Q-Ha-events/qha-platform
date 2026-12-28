import { createClient } from '@supabase/supabase-js';
import { normalize } from './normalize.ts';

const BATCH = 500;
const dryRun = process.argv.includes('--dry-run');

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta a variável ${name}`);
  return value;
}

// Não escrever o endereço nem chaves: os registos do GitHub Actions são públicos
async function download(): Promise<unknown> {
  const url = env('NOCARTAZ_URL');
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  } catch {
    throw new Error('Não foi possível contactar a API do No Cartaz.');
  }
  if (!response.ok) throw new Error(`A API do No Cartaz respondeu ${response.status}.`);
  return response.json();
}

function check(error: { message: string } | null, step: string) {
  if (error) throw new Error(`${step}: ${error.message}`);
}

async function main() {
  const seenAt = new Date().toISOString();
  const { total, rejected, rows } = normalize(await download(), seenAt);
  console.log(`Recebidos: ${total}. Válidos: ${rows.length}. Rejeitados: ${rejected}.`);

  if (rows.length === 0 || (total - rejected) / total < 0.9) {
    throw new Error('Importação interrompida: menos de 90% dos eventos são válidos.');
  }
  if (dryRun) {
    const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
    console.log(`Com coordenadas: ${count((r) => r.latitude !== null)}. Com imagem: ${count((r) => r.image_url !== null)}. Sem hora: ${count((r) => !r.time_known)}.`);
    console.log('Ensaio: nada foi gravado.');
    return;
  }

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const before = await db.from('events').select('id', { count: 'exact', head: true })
    .eq('source', 'no_cartaz').is('hidden_at', null);
  check(before.error, 'Contagem');

  for (let i = 0; i < rows.length; i += BATCH) {
    const { error } = await db.from('events')
      .upsert(rows.slice(i, i + BATCH), { onConflict: 'source,external_id' });
    check(error, `Lote ${i / BATCH + 1}`);
  }

  // Os novos entram como draft; os que a equipa rejeitar continuam rejeitados
  const published = await db.from('events').update({ status: 'published' })
    .eq('source', 'no_cartaz').eq('status', 'draft');
  check(published.error, 'Publicação');

  // Proteção: um JSON muito mais curto do que o habitual não esconde nada
  if (rows.length < (before.count ?? 0) * 0.5) {
    console.warn('Aviso: o JSON traz menos de metade do habitual; nenhum evento foi escondido.');
  } else {
    const hidden = await db.from('events').update({ hidden_at: seenAt }, { count: 'exact' })
      .eq('source', 'no_cartaz').is('hidden_at', null).lt('last_seen_at', seenAt);
    check(hidden.error, 'Esconder');
    console.log(`Escondidos: ${hidden.count ?? 0}.`);
  }
  console.log(`Gravados: ${rows.length}.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

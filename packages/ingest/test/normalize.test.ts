import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, parseDate, toRow } from '../src/normalize.ts';

const base = { id: 'a1', title: 'Exemplo', starts_at: '2026-12-28T22:00:00+00:00' };

test('datas sem fuso usam a hora de Lisboa, no inverno e no verão', () => {
  assert.equal(parseDate('2027-01-10T21:00:00')?.iso, '2027-01-10T21:00:00.000Z');
  assert.equal(parseDate('2027-07-10T21:00:00')?.iso, '2027-07-10T20:00:00.000Z');
});

test('dias sem hora ficam marcados', () => {
  assert.equal(parseDate('2026-12-29T00:00:00')?.timeKnown, false);
  assert.equal(parseDate('2026-12-28T23:59:59.997000')?.timeKnown, false);
  assert.equal(parseDate('2026-12-28T23:59:00+00:00')?.timeKnown, true);
});

test('fim anterior ao início e coordenadas incompletas ficam vazios', () => {
  const row = toRow({ ...base, ends_at: '2026-12-01T00:00:00+00:00', lat: 40 }, 'agora');
  assert.equal(row?.ends_at, null);
  assert.equal(row?.latitude, null);
});

test('rejeita sem título, remove repetidos e aceita a lista dentro de um objeto', () => {
  const result = normalize({ events: [base, base, { ...base, id: 'a2', title: ' ' }] }, 'agora');
  assert.deepEqual([result.total, result.rejected, result.rows.length], [3, 1, 1]);
});

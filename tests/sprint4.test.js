import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { createApp, fetch, cookieFor } from './helpers/auth.js';
import { openDatabase } from '../server/database.js';

async function fixture(t) {
  const db = openDatabase(':memory:');
  const server = createApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (path, method = 'GET', body) => fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { base, request };
}

test('Sprint 4: receitas e despesas, filtros, saldo negativo e exclusão recalculam o resumo', async t => {
  const { request } = await fixture(t);
  const entries = [
    { description: 'Manicure', type: 'income', amount: 6550, date: '2026-11-29', category: 'Atendimento' },
    { description: 'Materiais', type: 'expense', amount: 8010, date: '2026-11-29', category: 'Materiais' },
    { description: 'Produto', type: 'income', amount: 1000, date: '2026-10-01', category: 'Produtos' },
  ];
  const saved = [];
  for (const entry of entries) {
    const response = await request('/api/transactions', 'POST', entry);
    assert.equal(response.status, 201); saved.push(await response.json());
  }
  const summary = async query => (await request('/api/summary' + query)).json();
  assert.equal((await summary('?start=2026-11-29&end=2026-11-29')).balance, -1460);
  assert.equal((await summary('?start=2026-01-01&end=2026-12-31')).income, 7550);
  assert.equal((await summary('?start=2026-10-01&end=2026-11-30')).count, 3);
  assert.equal((await summary('?type=expense&category=Materiais&q=materiais')).expense, 8010);
  assert.equal((await summary('?type=income')).expenseCount, 0);
  assert.equal((await summary('?month=2026-12')).count, 0);
  for (const field of ['description', 'date', 'category']) {
    assert.equal((await request('/api/transactions', 'POST', { ...entries[0], [field]: '' })).status, 400);
  }
  assert.equal((await summary('')).count, 3, 'Invalid inputs must not insert records');
  assert.equal((await request(`/api/transactions/${saved[1].id}`, 'DELETE')).status, 200);
  assert.equal((await summary('')).balance, 7550);
  assert.equal((await request(`/api/transactions/${saved[1].id}`, 'DELETE')).status, 404);
  assert.equal((await request('/api/summary?start=2026-12-01&end=2026-11-01')).status, 400);
});

test('Sprint 4: UTF-8 dividido entre pacotes mantém os acentos', async t => {
  const { base, request } = await fixture(t);
  const bytes = Buffer.from(JSON.stringify({ name: 'João 💅', phone: '' }));
  const split = bytes.indexOf(Buffer.from('ã')) + 1;
  const cookie = await cookieFor(base);
  const status = await new Promise((resolve, reject) => {
    const req = httpRequest(base + '/api/clients', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie } }, res => {
      res.resume(); res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    req.write(bytes.subarray(0, split));
    setTimeout(() => req.end(bytes.subarray(split)), 30);
  });
  assert.equal(status, 201);
  assert.equal((await (await request('/api/clients')).json())[0].name, 'João 💅');
});

test('Sprint 4: limite de requisição e arquivos privados', async t => {
  const { request } = await fixture(t);
  assert.equal((await request('/api/clients', 'POST', { name: 'á'.repeat(10000) })).status, 413);
  for (const path of ['/data/financas.sqlite', '/.env', '/server/index.js']) {
    assert.equal((await request(path)).status, 404);
  }
  const page = await request('/');
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal((await request('/', 'HEAD')).status, 200);
  assert.equal((await request('/', 'HEAD')).headers.get('x-content-type-options'), 'nosniff');
});

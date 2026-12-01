import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../server/database.js';
import { createApp, fetch, cookieFor } from './helpers/auth.js';

test('Migração de banco existente, reinício, filtros e resumo pela API', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'mnunes-sprint3-'));
  const path = join(directory, 'test.sqlite');
  let db, server;
  try {
    // Reproduce the previous database without altering any production data.
    db = new DatabaseSync(path);
    db.exec(`CREATE TABLE services (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price INTEGER NOT NULL);
      INSERT INTO services VALUES (1, 'Manicure', 4500); PRAGMA user_version = 1;`);
    db.close(); db = openDatabase(path);
    assert.equal(db.prepare('SELECT price FROM services WHERE id = 1').get().price, 4500);
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 2);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    server = createApp(db).listen(0, '127.0.0.1'); await once(server, 'listening');
    let base = `http://127.0.0.1:${server.address().port}`;
    const post = async (route, body) => {
      const response = await fetch(base + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      assert.equal(response.status, 201); return response.json();
    };
    const client = await post('/api/clients', { name: 'Márcia' });
    for (const row of [
      { description: 'Manicure', type: 'income', amount: 4500, date: '2026-11-01', category: 'Atendimento', client_id: client.id },
      { description: 'Material', type: 'expense', amount: 1200, date: '2026-11-30', category: 'Materiais' },
      { description: 'Outro mês', type: 'income', amount: 1000, date: '2026-10-31', category: 'Outros' },
    ]) await post('/api/transactions', row);
    await new Promise(resolve => server.close(resolve)); db.close();
    db = openDatabase(path); server = createApp(db).listen(0, '127.0.0.1'); await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}`;
    const get = async route => { const response = await fetch(base + route); assert.equal(response.status, 200); return response.json(); };
    assert.equal((await get('/api/services'))[0].price, 4500);
    assert.equal((await get('/api/transactions')).length, 3);
    const summary = await get('/api/summary?month=2026-11');
    assert.equal(summary.income, 4500); assert.equal(summary.expense, 1200); assert.equal(summary.balance, 3300);
    const query = `month=2026-11&type=income&category=Atendimento&client_id=${client.id}&q=marcia`;
    assert.equal((await get('/api/transactions?' + query)).length, 1);
    assert.equal((await get('/api/summary?' + query)).income, 4500);
    assert.equal((await get('/api/summary?month=2027-01')).count, 0);
    assert.equal((await get('/api/summary?start=2026-10-01&end=2026-11-30')).income, 5500);
    assert.equal((await get('/api/transactions?start=2026-11-01&end=2026-11-01')).length, 1);
    assert.equal((await get('/api/summary?start=2026-11-02&end=2026-11-29')).count, 0);
    assert.equal((await fetch(base + '/api/summary?start=2026-12-01&end=2026-11-01')).status, 400);
    assert.equal((await fetch(base + '/api/transactions?start=2026-02-30')).status, 400);
    assert.equal((await fetch(base + '/api/summary?month=invalid')).status, 400);
    assert.equal((await fetch(base + '/finance.js')).status, 200);
    const rows = await get('/api/transactions?type=expense');
    assert.equal((await fetch(base + `/api/transactions/${rows[0].id}`, { method: 'DELETE' })).status, 200);
    assert.equal((await get('/api/summary?month=2026-11')).balance, 4500);
  } finally {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    db?.close(); rmSync(directory, { recursive: true });
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/index.js';
import { openDatabase } from '../server/database.js';
import { credentials } from './helpers/auth.js';

test('Login: dispositivos independentes, reinício, saída e expiração absoluta em 30 dias', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mnunes-auth-'));
  let time = Date.now(), db, server, base;
  async function start() {
    db = openDatabase(join(dir, 'db.sqlite'));
    server = createApp(db, { credentials, now: () => time }).listen(0, '127.0.0.1');
    await once(server, 'listening'); base = `http://127.0.0.1:${server.address().port}`;
  }
  const request = (path, cookie = '', method = 'GET', body) => fetch(base + path, {
    method, redirect: 'manual', headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const login = async () => {
    const res = await request('/api/auth/login', '', 'POST', { username: 'admin', password: 'test-password' });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('set-cookie'), /HttpOnly; SameSite=Strict; Max-Age=2592000/);
    return res.headers.get('set-cookie').split(';')[0];
  };
  try {
    await start();
    for (const route of ['/api/clients', '/api/services', '/api/transactions', '/api/summary']) assert.equal((await request(route)).status, 401);
    assert.equal((await request('/api/services', '', 'POST', { name: 'Blocked', price: 100 })).status, 401);
    assert.equal((await request('/')).status, 302);
    assert.equal((await request('/login')).status, 200);
    assert.equal((await request('/api/auth/login', '', 'POST', { username: 'admin', password: 'wrong' })).status, 401);
    const first = await login(), second = await login();
    assert.notEqual(first, second);
    assert.equal((await request('/api/services', first)).status, 200);
    assert.equal((await request('/api/services', 'mnunes_session=forged')).status, 401);
    await new Promise(resolve => server.close(resolve)); db.close(); await start();
    assert.equal((await request('/api/services', first)).status, 200);
    assert.equal((await request('/api/services')).status, 401, 'New device must log in');
    const logout = await request('/api/auth/logout', first, 'POST', {});
    assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
    assert.equal((await request('/api/services', first)).status, 401);
    assert.equal((await request('/api/services', second)).status, 200);
    time += 30 * 86400000 - 1;
    assert.equal((await request('/api/services', second)).status, 200);
    time++;
    assert.equal((await request('/api/services', second)).status, 401);
    assert.equal((await request('/', second)).status, 302);
  } finally {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    db?.close(); rmSync(dir, { recursive: true });
  }
});

test('Login: HTTPS, origem externa e limitação de tentativas', async () => {
  const db = openDatabase(':memory:');
  const server = createApp(db, { credentials }).listen(0, '127.0.0.1');
  await once(server, 'listening'); const base = `http://127.0.0.1:${server.address().port}`;
  const login = (password, headers = {}) => fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ username: 'admin', password }) });
  try {
    assert.equal((await login('test-password', { Origin: 'https://untrusted.example' })).status, 403);
    const secure = await login('test-password', { 'X-Forwarded-Proto': 'https' });
    assert.match(secure.headers.get('set-cookie'), /; Secure/);
    for (let i = 0; i < 10; i++) assert.equal((await login('wrong')).status, 401);
    assert.equal((await login('wrong')).status, 429);
  } finally { await new Promise(resolve => server.close(resolve)); db.close(); }
});

import { scryptSync } from 'node:crypto';
import { createApp as app } from '../../server/index.js';
const salt = '0123456789abcdef0123456789abcdef';
export const credentials = { username: 'admin', salt, hash: scryptSync('test-password', salt, 64).toString('hex') };
export const createApp = db => app(db, { credentials });
const cookies = new Map();
export async function cookieFor(base) {
  if (!cookies.has(base)) {
    const res = await globalThis.fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: 'test-password' }) });
    if (!res.ok) throw new Error('Test login failed');
    cookies.set(base, res.headers.get('set-cookie').split(';')[0]);
  }
  return cookies.get(base);
}
export async function fetch(url, options = {}) {
  const cookie = await cookieFor(new URL(url).origin);
  return globalThis.fetch(url, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers, Cookie: cookie } });
}

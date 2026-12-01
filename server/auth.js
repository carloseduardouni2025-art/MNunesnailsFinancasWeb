import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';

const derive = promisify(scrypt);
export const SESSION_SECONDS = 30 * 24 * 60 * 60;

export function createAuth(db, options = {}) {
  const credentials = options.credentials || JSON.parse(readFileSync(new URL('../data/auth.json', import.meta.url), 'utf8'));
  if (!credentials.username || !/^[a-f0-9]{32}$/.test(credentials.salt) || !/^[a-f0-9]{128}$/.test(credentials.hash)) throw new Error('Configuração de login inválida');
  // Changing credentials invalidates previous sessions after restarting the server.
  const digest = token => createHash('sha256').update(credentials.hash + token).digest('hex');
  const now = options.now || Date.now;
  db.exec(`CREATE TABLE IF NOT EXISTS auth_sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS auth_attempts (address TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL);`);
  const token = req => (req.headers.cookie || '').split(';').map(value => value.trim()).find(value => value.startsWith('mnunes_session='))?.slice(15) || '';
  const secure = req => req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
  const cookie = (req, value, seconds) => `mnunes_session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure(req) ? '; Secure' : ''}`;
  return {
    authenticated(req) {
      const value = token(req);
      return /^[a-f0-9]{64}$/.test(value) && !!db.prepare('SELECT 1 FROM auth_sessions WHERE token_hash = ? AND expires_at > ?').get(digest(value), now());
    },
    async handle(req, res, pathname, json) {
      if (pathname === '/api/auth/session' && req.method === 'GET') {
        json(this.authenticated(req) ? 200 : 401, this.authenticated(req) ? { username: credentials.username } : { error: 'Faça login para continuar.' }); return true;
      }
      if (!['/api/auth/login', '/api/auth/logout'].includes(pathname)) return false;
      if (req.method !== 'POST') { json(405, { error: 'Método não permitido' }); return true; }
      if (pathname.endsWith('/logout')) {
        db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(digest(token(req)));
        res.setHeader('Set-Cookie', cookie(req, '', 0)); json(200, { success: true }); return true;
      }
      db.prepare('DELETE FROM auth_attempts WHERE expires_at <= ?').run(now());
      const address = req.socket.remoteAddress || 'local';
      const attempt = db.prepare('SELECT count FROM auth_attempts WHERE address = ?').get(address);
      if (attempt?.count >= 10) { res.setHeader('Retry-After', '900'); json(429, { error: 'Muitas tentativas. Aguarde 15 minutos e tente novamente.' }); return true; }
      // Reserve the attempt before awaiting input or password hashing.
      db.prepare(`INSERT INTO auth_attempts VALUES (?, 1, ?) ON CONFLICT(address) DO UPDATE SET count = count + 1`).run(address, now() + 900000);
      const chunks = []; let length = 0; let body;
      try {
        for await (const chunk of req) { length += chunk.length; if (length > 4096) throw new Error(); chunks.push(chunk); }
        body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch { json(400, { error: 'Dados de login inválidos.' }); return true; }
      if (typeof body?.username !== 'string' || typeof body?.password !== 'string' || body.password.length > 200) { json(400, { error: 'Dados de login inválidos.' }); return true; }
      const hash = await derive(body.password, credentials.salt, 64);
      if (!timingSafeEqual(hash, Buffer.from(credentials.hash, 'hex')) || body.username !== credentials.username) {
        json(401, { error: 'Usuário ou senha incorretos.' }); return true;
      }
      db.prepare('DELETE FROM auth_attempts WHERE address = ?').run(address);
      db.prepare('DELETE FROM auth_sessions WHERE expires_at <= ? OR token_hash = ?').run(now(), digest(token(req)));
      const value = randomBytes(32).toString('hex');
      db.prepare('INSERT INTO auth_sessions VALUES (?, ?)').run(digest(value), now() + SESSION_SECONDS * 1000);
      res.setHeader('Set-Cookie', cookie(req, value, SESSION_SECONDS));
      json(200, { username: credentials.username }); return true;
    },
  };
}

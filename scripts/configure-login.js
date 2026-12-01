import { randomBytes, scryptSync } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';

const password = process.env.MNUNES_ADMIN_PASSWORD;
if (!password || password.length < 6 || password.length > 200) {
  console.error('Defina MNUNES_ADMIN_PASSWORD com uma senha de 6 a 200 caracteres.');
  process.exit(1);
}
const salt = randomBytes(16).toString('hex');
mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../data/auth.json', import.meta.url), JSON.stringify({
  username: 'admin', salt, hash: scryptSync(password, salt, 64).toString('hex'),
}, null, 2));
console.log('Login configurado. Reinicie o servidor para aplicar.');

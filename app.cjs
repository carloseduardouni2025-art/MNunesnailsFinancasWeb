// Hostinger Node.js entry point. Keep credentials and SQLite outside the checkout.
const { homedir } = require('node:os');
const { join } = require('node:path');
const { openDatabase } = require('./server/database.js');
const { createApp } = require('./server/index.js');

const { MNUNES_AUTH_SALT: salt, MNUNES_AUTH_HASH: hash } = process.env;
if (!salt || !hash) throw new Error('Configure MNUNES_AUTH_SALT e MNUNES_AUTH_HASH na hospedagem.');

const db = openDatabase(process.env.DATABASE_PATH || join(homedir(), '.mnunesnails', 'financas.sqlite'));
const app = createApp(db, { credentials: { username: 'admin', salt, hash } });
app.listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log('MNunesnails online'));

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDatabase(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 2) { db.close(); throw new Error('Versão do banco mais recente que a aplicação'); }
  db.exec(`PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, price INTEGER NOT NULL CHECK(price >= 0)
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY, description TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
      amount INTEGER NOT NULL CHECK(amount > 0), date TEXT NOT NULL,
      category TEXT NOT NULL, client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL
    );
    `);
  if (version < 2) {
    try {
      db.exec(`BEGIN IMMEDIATE;
        CREATE INDEX IF NOT EXISTS transactions_date ON transactions(date);
        CREATE INDEX IF NOT EXISTS transactions_client ON transactions(client_id);
        CREATE INDEX IF NOT EXISTS transactions_type_category ON transactions(type, category);
        PRAGMA user_version = 2;
        COMMIT;`);
    } catch (error) { db.exec('ROLLBACK'); db.close(); throw error; }
  }
  return db;
}

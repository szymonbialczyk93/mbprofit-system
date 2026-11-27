// Połączenie z bazą: PostgreSQL (DATABASE_URL=postgres://…) na serwerze,
// lokalnie PGlite — PostgreSQL w pliku (folder .data/pglite), bez instalacji.
import path from 'node:path';
import * as fs from 'node:fs';
import * as schema from './schema';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export async function createDb(): Promise<Db> {
  const url = process.env.DATABASE_URL ?? '';
  if (url.startsWith('postgres')) {
    const { Pool } = await import('pg');
    const { drizzle } = await import('drizzle-orm/node-postgres');
    return drizzle(new Pool({ connectionString: url, max: 10 }), { schema }) as unknown as Db;
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const dir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), url || '.data/pglite');
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  zablokujKatalog(dir);
  const pg = new PGlite(dir);
  zamykajPrzyWyjsciu(pg);
  return drizzle(pg, { schema }) as unknown as Db;
}

/**
 * PGlite nie ma własnej blokady: dwa procesy na tym samym folderze (np. serwer + skrypt) uszkadzają bazę.
 * Plik `<folder>.lock` z numerem procesu — drugi proces dostaje czytelny błąd zamiast zepsuć dane.
 */
function zablokujKatalog(dir: string) {
  const plik = `${dir}.lock`;
  try {
    const pid = Number(fs.readFileSync(plik, 'utf8'));
    if (pid && pid !== process.pid) {
      let zyje = false;
      try { process.kill(pid, 0); zyje = true; } catch { /* proces nie istnieje — blokada nieaktualna */ }
      if (zyje) throw new Error(`Lokalna baza (${path.basename(dir)}) jest używana przez inny proces (PID ${pid}), np. uruchomiony serwer \`npm run dev\`. Zatrzymaj go (Ctrl+C) i spróbuj ponownie — jednoczesny dostęp uszkadza bazę.`);
    }
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Lokalna baza')) throw e;
  }
  fs.writeFileSync(plik, String(process.pid));
  process.once('exit', () => { try { if (Number(fs.readFileSync(plik, 'utf8')) === process.pid) fs.unlinkSync(plik); } catch { /* już usunięta */ } });
}

/** Poprawne zamknięcie bazy przy Ctrl+C / zatrzymaniu procesu (zapis punktu kontrolnego) */
function zamykajPrzyWyjsciu(pg: { close: () => Promise<void> }) {
  let zamykanie = false;
  const zamknij = (sygnal: NodeJS.Signals) => {
    if (zamykanie) return;
    zamykanie = true;
    pg.close().catch(() => {}).finally(() => process.exit(sygnal === 'SIGINT' ? 130 : 143));
  };
  process.once('SIGINT', zamknij);
  process.once('SIGTERM', zamknij);
}

export async function migrateDb(db: Db) {
  const migrationsFolder = path.resolve(/*turbopackIgnore: true*/ process.cwd(), 'drizzle');
  if ((process.env.DATABASE_URL ?? '').startsWith('postgres')) {
    const { migrate } = await import('drizzle-orm/node-postgres/migrator');
    await migrate(db as never, { migrationsFolder });
  } else {
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    await migrate(db as never, { migrationsFolder });
  }
}

// Połączenie z bazą: PostgreSQL (DATABASE_URL=postgres://…) na serwerze,
// lokalnie PGlite — PostgreSQL w pliku (folder .data/pglite), bez instalacji.
import path from 'node:path';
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
  const { mkdirSync } = await import('node:fs');
  mkdirSync(path.dirname(dir), { recursive: true });
  return drizzle(new PGlite(dir), { schema }) as unknown as Db;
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

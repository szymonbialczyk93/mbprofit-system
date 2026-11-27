import 'server-only';
import { createDb, migrateDb, type Db } from './client';
import { kopiaAutomatyczna } from './kopia';

// jedna instancja na proces (także przy przeładowaniach w trybie dev);
// przy pierwszym połączeniu aplikacja sama wykonuje brakujące migracje schematu,
// a przy lokalnej bazie (PGlite) robi też kopię danych do .data/kopie
const g = globalThis as unknown as { __db?: Promise<Db> };
export const getDb = (): Promise<Db> =>
  (g.__db ??= createDb().then(async (db) => {
    await migrateDb(db);
    if (!(process.env.DATABASE_URL ?? '').startsWith('postgres')) {
      kopiaAutomatyczna(db).then((p) => console.log(`[baza] kopia automatyczna: ${p}`)).catch((e) => console.error('[baza] kopia nieudana:', e));
    }
    return db;
  }).catch((e) => { g.__db = undefined; throw e; }));

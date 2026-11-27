// Przeniesienie danych między bazami (lokalny PGlite → PostgreSQL na serwerze i odwrotnie).
//
//   Eksport (z bazy wskazanej przez DATABASE_URL; puste = lokalny PGlite):
//     npm run db:eksport                      → ../dane/eksport/baza-RRRR-MM-DD.json
//     npm run db:eksport -- plik.json
//   Import (do NOWEJ, pustej bazy; skrypt sam tworzy tabele — NIE uruchamiaj wcześniej `db:setup`,
//   bo ten zaimportuje dane z CSV, a import wymaga pustych tabel):
//     npm run db:import -- plik.json
//   Konto administratora przychodzi z eksportem (z dotychczasowym hasłem).
//
// Plik eksportu zawiera dane osobowe — przechowuj go poza repozytorium i usuń po przeniesieniu.
// Pliki zdjęć i dokumentów (folder uploads/) przenieś osobno, np. scp/rsync.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { getTableColumns, getTableName, sql, type Table } from 'drizzle-orm';
import { createDb, migrateDb } from '../src/db/client';
import * as s from '../src/db/schema';

// Kolejność zgodna z kluczami obcymi (sesje logowania celowo pominięte)
const TABELE: Table[] = [
  s.pracownicy, s.pojazdy, s.brygadyMpo, s.slownik, s.uzytkownicy,
  s.zgloszenia, s.zdarzenia, s.zdjecia,
  s.nieobecnosci, s.limityUrlopow,
  s.rozpiski, s.rozpiskaPozycje,
  s.pojazdyTerminy, s.naprawy, s.usterki, s.pojazdyPliki,
];

type Plik = { wersja: 1; utworzono: string; tabele: Record<string, Record<string, unknown>[]> };

async function eksport(cel: string) {
  const db = await createDb();
  const out: Plik = { wersja: 1, utworzono: new Date().toISOString(), tabele: {} };
  for (const t of TABELE) {
    out.tabele[getTableName(t)] = (await db.select().from(t)) as Record<string, unknown>[];
    console.log(`  ${getTableName(t).padEnd(24)} ${out.tabele[getTableName(t)].length}`);
  }
  mkdirSync(path.dirname(cel), { recursive: true });
  writeFileSync(cel, JSON.stringify(out), 'utf8');
  console.log(`Zapisano: ${cel}\nUWAGA: plik zawiera dane osobowe — nie wysyłaj go mailem ani nie dodawaj do repozytorium.`);
}

async function importuj(zrodlo: string) {
  const plik = JSON.parse(readFileSync(zrodlo, 'utf8')) as Plik;
  if (plik.wersja !== 1) throw new Error('Nieznana wersja pliku eksportu');
  const db = await createDb();
  await migrateDb(db);
  // bezpiecznik: import tylko do pustej bazy
  for (const t of TABELE) {
    const r = (await db.execute(sql`select count(*)::int as n from ${t}`)) as unknown as { rows: { n: number }[] };
    if (r.rows[0].n > 0) throw new Error(`Tabela ${getTableName(t)} nie jest pusta (${r.rows[0].n} wierszy). Import tylko do nowej bazy.`);
  }
  for (const t of TABELE) {
    const nazwa = getTableName(t);
    const kolumny = getTableColumns(t);
    // znaczniki czasu wracają z JSON jako tekst — zamiana na Date
    const czasowe = Object.entries(kolumny).filter(([, c]) => c.dataType === 'date').map(([k]) => k);
    const wiersze = (plik.tabele[nazwa] ?? []).map((w) => {
      const x = { ...w };
      for (const k of czasowe) if (x[k]) x[k] = new Date(x[k] as string);
      return x;
    });
    for (let i = 0; i < wiersze.length; i += 500) await db.insert(t).values(wiersze.slice(i, i + 500) as never);
    // licznik identyfikatorów (serial) ustawiony za ostatnim id
    if ('id' in kolumny && (kolumny.id as { columnType: string }).columnType === 'PgSerial') {
      await db.execute(sql.raw(`select setval(pg_get_serial_sequence('${nazwa}', 'id'), coalesce((select max(id) from ${nazwa}), 0) + 1, false)`));
    }
    console.log(`  ${nazwa.padEnd(24)} ${wiersze.length}`);
  }
  console.log('Import zakończony. Pamiętaj o przeniesieniu folderu uploads/.');
}

const [tryb, plikArg] = process.argv.slice(2);
const domyslny = path.resolve(process.cwd(), '..', 'dane', 'eksport', `baza-${new Date().toISOString().slice(0, 10)}.json`);
const zadanie = tryb === 'eksport' ? eksport(plikArg ? path.resolve(plikArg) : domyslny)
  : tryb === 'import' && plikArg ? importuj(path.resolve(plikArg))
    : Promise.reject(new Error('Użycie: tsx scripts/przenies-dane.ts eksport [plik.json] | import plik.json'));
zadanie.then(() => process.exit(0)).catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });

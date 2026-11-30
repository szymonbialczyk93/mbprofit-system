// Zrzut całej bazy do JSON — wspólny dla skryptu przenoszenia danych i automatycznej kopii przy starcie.
import path from 'node:path';
import * as fs from 'node:fs';
import { getTableName, type Table } from 'drizzle-orm';
import * as s from './schema';
import type { Db } from './client';

// Kolejność zgodna z kluczami obcymi (sesje logowania celowo pominięte)
export const TABELE: Table[] = [
  s.pracownicy, s.pojazdy, s.brygadyMpo, s.slownik, s.uzytkownicy,
  s.zgloszenia, s.zdarzenia, s.zdjecia,
  s.nieobecnosci, s.limityUrlopow,
  s.rozpiskaSekcje, s.rozpiski, s.rozpiskaPozycje,
  s.pojazdyTerminy, s.wizytySerwisowe, s.naprawy, s.usterki, s.pojazdyPliki,
  s.pojazdyPrzeglady, s.pracownicyTerminy,
];

export type PlikEksportu = { wersja: 1; utworzono: string; tabele: Record<string, Record<string, unknown>[]> };

export async function zrzutBazy(db: Db): Promise<PlikEksportu> {
  const out: PlikEksportu = { wersja: 1, utworzono: new Date().toISOString(), tabele: {} };
  for (const t of TABELE) out.tabele[getTableName(t)] = (await db.select().from(t)) as Record<string, unknown>[];
  return out;
}

/** Automatyczna kopia lokalnej bazy: `.data/kopie/baza-RRRR-MM-DD_GGMM.json`, zostaje `ile` najnowszych */
export async function kopiaAutomatyczna(db: Db, ile = 10) {
  const katalog = path.resolve(/*turbopackIgnore: true*/ process.cwd(), '.data', 'kopie');
  fs.mkdirSync(katalog, { recursive: true });
  const znacznik = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Warsaw' }).slice(0, 16).replace(' ', '_').replace(':', '');
  const cel = path.join(/*turbopackIgnore: true*/ katalog, `baza-${znacznik}.json`);
  fs.writeFileSync(cel, JSON.stringify(await zrzutBazy(db)), 'utf8');
  const stare = fs.readdirSync(katalog).filter((f) => /^baza-.*\.json$/.test(f)).sort().reverse().slice(ile);
  for (const f of stare) fs.unlinkSync(path.join(/*turbopackIgnore: true*/ katalog, f));
  return cel;
}

import 'server-only';
import { inArray, ne } from 'drizzle-orm';
import { POZA_FLOTA } from './flota';
import { getDb } from '@/db';
import { pojazdy, pojazdyPrzeglady, naprawy } from '@/db/schema';
import { dzisISO } from './zgloszenia';
import { TYPY_PRZEGLADOW, ostatniaWymiana, stanPrzegladu, type Ostatnia, type StanPrzegladu } from './przeglady-stan';

export type PrzegladPojazdu = {
  typ: string; interwalKm: number | null; interwalMies: number | null; bazaData: string | null; bazaKm: number | null;
  ostatnia: Ostatnia | null; stan: StanPrzegladu | null;
};

/**
 * Plan przeglądów ze stanem (dla wskazanych pojazdów albo całej floty): pojazdId → lista ustawionych interwałów.
 * `tylkoFlota` pomija sprzedane i wycofane, `zUkrytymi: false` pomija pojazdy ukryte (widoczne tylko dla administratora).
 */
export async function przegladyPojazdow(pojazdIds?: string[], opcje: { tylkoFlota?: boolean; zUkrytymi?: boolean } = {}): Promise<Map<string, PrzegladPojazdu[]>> {
  const { tylkoFlota = false, zUkrytymi = true } = opcje;
  const db = await getDb();
  const filtr = (kol: typeof pojazdyPrzeglady.pojazdId | typeof naprawy.pojazdId | typeof pojazdy.id) => (pojazdIds ? inArray(kol, pojazdIds.length ? pojazdIds : ['-']) : undefined);
  const [plany, wpisy, auta] = await Promise.all([
    db.select().from(pojazdyPrzeglady).where(filtr(pojazdyPrzeglady.pojazdId)),
    db.select({ pojazdId: naprawy.pojazdId, data: naprawy.data, przebieg: naprawy.przebieg, czynnosci: naprawy.czynnosci }).from(naprawy).where(ne(naprawy.czynnosci, '')),
    db.select({ id: pojazdy.id, przebieg: pojazdy.przebieg, status: pojazdy.status, ukryty: pojazdy.ukryty }).from(pojazdy).where(filtr(pojazdy.id)),
  ]);
  const km = new Map(auta.map((a) => [a.id, a.przebieg]));
  const pominiete = new Set(auta.filter((a) => (tylkoFlota && POZA_FLOTA.includes(a.status)) || (!zUkrytymi && (a.ukryty || a.status === 'prywatny'))).map((a) => a.id));
  const dzis = dzisISO();
  const wynik = new Map<string, PrzegladPojazdu[]>();
  for (const p of plany) {
    if ((!p.interwalKm && !p.interwalMies) || pominiete.has(p.pojazdId)) continue;
    const ostatnia = ostatniaWymiana(p.typ, wpisy.filter((w) => w.pojazdId === p.pojazdId), p);
    const lista = wynik.get(p.pojazdId) ?? [];
    lista.push({ typ: p.typ, interwalKm: p.interwalKm, interwalMies: p.interwalMies, bazaData: p.bazaData, bazaKm: p.bazaKm, ostatnia, stan: stanPrzegladu(p, ostatnia, km.get(p.pojazdId) ?? null, dzis) });
    wynik.set(p.pojazdId, lista.sort((a, b) => TYPY_PRZEGLADOW.findIndex((t) => t.kod === a.typ) - TYPY_PRZEGLADOW.findIndex((t) => t.kod === b.typ)));
  }
  return wynik;
}

/** Liczba przeglądów po terminie (licznik w menu „Flota”) */
export async function liczbaPrzegladowPoTerminie(zUkrytymi = false) {
  let n = 0;
  for (const lista of (await przegladyPojazdow(undefined, { tylkoFlota: true, zUkrytymi })).values()) n += lista.filter((p) => p.stan?.kod === 'po').length;
  return n;
}

'use server';
// Sekcje rozpiski: dodawanie, zmiana nazwy (np. Kłaj → Wieliczka), kolejność, „bez auta”, wyłączanie.
import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import type { Db } from '@/db/client';
import { rozpiskaSekcje, rozpiskaPozycje } from '@/db/schema';
import { wymagajBiura } from '@/lib/auth';
import { pobierzSekcje, SEKCJE_DOMYSLNE } from '@/lib/rozpiska';
import { bezOgonkow } from '@/lib/szukaj';

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
export type Wynik = { blad?: string; ok?: string };
const odswiez = () => { revalidatePath('/rozpiska', 'layout'); revalidatePath('/kierowca'); };

/** Pierwsza zmiana listy: zapisz sekcje domyślne do bazy, żeby dało się je edytować */
async function zapewnijSekcje(db: Db) {
  const [jest] = await db.select({ kod: rozpiskaSekcje.kod }).from(rozpiskaSekcje).limit(1);
  if (!jest) await db.insert(rozpiskaSekcje).values(SEKCJE_DOMYSLNE);
}

export async function dodajSekcje(_: Wynik, fd: FormData): Promise<Wynik> {
  await wymagajBiura();
  const nazwa = s(fd, 'nazwa').slice(0, 40);
  if (!nazwa) return { blad: 'Podaj nazwę sekcji, np. Wieliczka.' };
  const db = await getDb();
  await zapewnijSekcje(db);
  const sekcje = await pobierzSekcje(db);
  if (sekcje.some((x) => x.nazwa.toLowerCase() === nazwa.toLowerCase())) return { blad: `Sekcja „${nazwa}” już jest.` };
  // kod: wpisany albo z pierwszych liter nazwy (WIE, WIE2…) — zapisuje się w wierszach rozpiski i w historii obecności
  const wpisany = s(fd, 'kod').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const baza = wpisany || bezOgonkow(nazwa).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'SEK';
  if (wpisany && sekcje.some((x) => x.kod === wpisany)) return { blad: `Kod „${wpisany}” jest już zajęty.` };
  let kod = baza;
  for (let i = 2; sekcje.some((x) => x.kod === kod); i++) kod = `${baza}${i}`;
  await db.insert(rozpiskaSekcje).values({ kod, nazwa, kolejnosc: Math.max(0, ...sekcje.map((x) => x.kolejnosc)) + 1, bezAuta: fd.get('bez_auta') === 'tak', aktywna: true });
  odswiez();
  return { ok: `Dodano sekcję „${nazwa}” (kod ${kod}).` };
}

export async function zapiszSekcje(_: Wynik, fd: FormData): Promise<Wynik> {
  await wymagajBiura();
  const kod = s(fd, 'kod'), nazwa = s(fd, 'nazwa').slice(0, 40);
  if (!nazwa) return { blad: 'Nazwa nie może być pusta.' };
  const db = await getDb();
  await zapewnijSekcje(db);
  const sekcje = await pobierzSekcje(db);
  if (sekcje.some((x) => x.kod !== kod && x.nazwa.toLowerCase() === nazwa.toLowerCase())) return { blad: `Sekcja „${nazwa}” już jest.` };
  await db.update(rozpiskaSekcje).set({ nazwa, bezAuta: fd.get('bez_auta') === 'tak', aktywna: fd.get('aktywna') === 'tak' }).where(eq(rozpiskaSekcje.kod, kod));
  odswiez();
  return { ok: 'Zapisano.' };
}

export async function przesunSekcje(fd: FormData) {
  await wymagajBiura();
  const db = await getDb();
  await zapewnijSekcje(db);
  const lista = await pobierzSekcje(db);
  const i = lista.findIndex((x) => x.kod === s(fd, 'kod'));
  const j = i + (s(fd, 'kierunek') === 'gora' ? -1 : 1);
  if (i < 0 || j < 0 || j >= lista.length) return;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  for (const [k, x] of lista.entries()) await db.update(rozpiskaSekcje).set({ kolejnosc: k + 1 }).where(eq(rozpiskaSekcje.kod, x.kod));
  odswiez();
}

/** Usunięcie tylko nieużywanej sekcji (np. dodanej pomyłkowo); używane można wyłączyć */
export async function usunSekcje(fd: FormData) {
  await wymagajBiura();
  const kod = s(fd, 'kod');
  const db = await getDb();
  const [uzyta] = await db.select({ id: rozpiskaPozycje.id }).from(rozpiskaPozycje).where(eq(rozpiskaPozycje.sekcja, kod)).limit(1);
  if (uzyta) return;
  await zapewnijSekcje(db);
  await db.delete(rozpiskaSekcje).where(eq(rozpiskaSekcje.kod, kod));
  odswiez();
}

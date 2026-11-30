import 'server-only';
// Pobyty aut w serwisach zewnętrznych (wspólne dla panelu /serwis i panelu biura).
import { and, eq, inArray, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { pojazdy, wizytySerwisowe, uzytkownicy } from '@/db/schema';
import { POZA_FLOTA, widocznePojazdy } from './flota';

export const OTWARTE_WIZYTY = ['w_serwisie', 'gotowy'];
export const STATUSY_WIZYT = [
  { kod: 'w_serwisie', nazwa: 'W serwisie', kolor: 'bg-amber-100 text-amber-800' },
  { kod: 'gotowy', nazwa: 'Gotowe do odbioru', kolor: 'bg-sky-100 text-sky-800' },
  { kod: 'odebrany', nazwa: 'Odebrane', kolor: 'bg-zinc-200 text-zinc-700' },
];
export const statusWizyty = (k: string) => STATUSY_WIZYT.find((s) => s.kod === k) ?? STATUSY_WIZYT[0];

/** Otwarty pobyt w serwisie (w serwisie / gotowe do odbioru) dla pojazdów */
export async function otwarteWizyty(pojazdIds?: string[]) {
  const db = await getDb();
  return db.select().from(wizytySerwisowe).where(and(
    inArray(wizytySerwisowe.status, OTWARTE_WIZYTY),
    pojazdIds ? inArray(wizytySerwisowe.pojazdId, pojazdIds.length ? pojazdIds : ['-']) : undefined,
  ));
}

/** Przyjęcie auta do serwisu: nowy pobyt + status pojazdu „w serwisie” (rozpiska blokuje auto) */
export async function przyjmijDoSerwisu(p: { pojazdId: string; serwisId: number; opis: string; kto: string }): Promise<string | null> {
  const db = await getDb();
  const [auto] = await db.select().from(pojazdy).where(eq(pojazdy.id, p.pojazdId));
  if (!auto) return 'Nie ma takiego pojazdu.';
  if (POZA_FLOTA.includes(auto.status)) return 'Ten pojazd nie jest już we flocie.';
  if (auto.ukryty) return 'Pojazd jest ukryty — odkryj go w karcie pojazdu, aby przekazać do serwisu.';
  const [firma] = await db.select().from(uzytkownicy).where(and(eq(uzytkownicy.id, p.serwisId), eq(uzytkownicy.rola, 'serwis')));
  if (!firma) return 'Nie ma takiego serwisu.';
  const [otwarta] = await otwarteWizyty([p.pojazdId]);
  if (otwarta) return otwarta.serwisId === p.serwisId ? 'To auto jest już przyjęte przez ten serwis.' : `To auto jest już w serwisie: ${otwarta.serwis}.`;
  await db.insert(wizytySerwisowe).values({ pojazdId: p.pojazdId, serwisId: firma.id, serwis: firma.nazwa, opis: p.opis, poprzedniStatus: auto.status, przyjal: p.kto });
  // auto prywatne zostaje prywatne (nie pojawia się dyspozytorom jako „w serwisie”)
  if (auto.status !== 'prywatny') await db.update(pojazdy).set({ status: 'serwis' }).where(eq(pojazdy.id, p.pojazdId));
  return null;
}

/** Serwis zmienia status swojego pobytu: gotowe do odbioru albo cofnięcie do „w serwisie” */
export async function zmienStanWizyty(wizytaId: number, serwisId: number, status: 'gotowy' | 'w_serwisie') {
  const db = await getDb();
  const r = await db.update(wizytySerwisowe).set({ status, gotowe: status === 'gotowy' ? new Date() : null })
    .where(and(eq(wizytySerwisowe.id, wizytaId), eq(wizytySerwisowe.serwisId, serwisId), inArray(wizytySerwisowe.status, OTWARTE_WIZYTY)))
    .returning({ pojazdId: wizytySerwisowe.pojazdId });
  return r[0]?.pojazdId ?? null;
}

/** Biuro potwierdza odbiór: pobyt zamknięty, auto wraca do pracy (status „aktywny”) */
export async function potwierdzOdbior(wizytaId: number, kto: string) {
  const db = await getDb();
  const [w] = await db.update(wizytySerwisowe).set({ status: 'odebrany', odebrano: new Date(), odebral: kto })
    .where(and(eq(wizytySerwisowe.id, wizytaId), inArray(wizytySerwisowe.status, OTWARTE_WIZYTY))).returning();
  if (!w) return null;
  const [auto] = await db.select().from(pojazdy).where(eq(pojazdy.id, w.pojazdId));
  // zmieniamy tylko status ustawiony przez serwis; jeśli biuro w międzyczasie ustawiło inny (np. „nieczynny”), zostaje
  if (auto?.status === 'serwis') await db.update(pojazdy).set({ status: 'aktywny' }).where(eq(pojazdy.id, w.pojazdId));
  return w.pojazdId;
}

/** Liczba aut gotowych do odbioru — licznik w menu „Flota” (auta ukryte i prywatne liczy tylko administratorowi) */
export async function liczbaGotowych(zUkrytymi = false) {
  const db = await getDb();
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(wizytySerwisowe).innerJoin(pojazdy, eq(pojazdy.id, wizytySerwisowe.pojazdId))
    .where(and(eq(wizytySerwisowe.status, 'gotowy'), widocznePojazdy(zUkrytymi)));
  return r.n;
}

/** Konta serwisów (do przekazania auta przez biuro) */
export async function listaSerwisow() {
  const db = await getDb();
  return db.select({ id: uzytkownicy.id, nazwa: uzytkownicy.nazwa }).from(uzytkownicy)
    .where(and(eq(uzytkownicy.rola, 'serwis'), eq(uzytkownicy.aktywny, true))).orderBy(uzytkownicy.nazwa);
}

/** Serwis może usunąć własny wpis w ciągu 24 h — granica czasowa */
export const granicaUsuwaniaWpisu = () => new Date(Date.now() - 864e5);

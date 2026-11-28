'use server';
import { revalidatePath } from 'next/cache';
import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import type { Db } from '@/db/client';
import { pracownicy, slownik, sesje } from '@/db/schema';
import { wymagajBiura } from '@/lib/auth';
import { hashHasla } from '@/lib/hasla';
import { STATUSY_PRACOWNIKOW, statusPozwalaNaLogowanie } from '@/lib/pracownicy';

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
export type WynikPracownika = { blad?: string; ok?: string };

const odswiezPracownikow = () => {
  revalidatePath('/slowniki');
  revalidatePath('/rozpiska', 'layout');
  revalidatePath('/urlopy', 'layout');
  revalidatePath('/kierowca', 'layout');
};

async function usunSesjePracownika(db: Db, id: string) {
  await db.delete(sesje).where(and(eq(sesje.pracownikId, id), eq(sesje.typ, 'kierowca')));
}

export async function dodajPracownika(_: WynikPracownika, fd: FormData): Promise<WynikPracownika> {
  await wymagajBiura();
  const imie = s(fd, 'imie'), nazwisko = s(fd, 'nazwisko');
  if (!imie || !nazwisko) return { blad: 'Podaj imię i nazwisko pracownika.' };
  if (imie.length > 100 || nazwisko.length > 100) return { blad: 'Imię i nazwisko mogą mieć najwyżej po 100 znaków.' };
  const db = await getDb();
  for (let proba = 0; proba < 5; proba++) {
    const [{ max }] = await db.select({ max: sql<number>`coalesce(max(substring(${pracownicy.id} from 2)::int), 0)::int` }).from(pracownicy);
    const id = `P${String(max + 1).padStart(3, '0')}`;
    const [p] = await db.insert(pracownicy).values({
      id, imie, nazwisko, pseudonim: s(fd, 'pseudonim'), telefon: s(fd, 'telefon'),
      firma: s(fd, 'firma'), umowa: s(fd, 'umowa').toUpperCase(), stanowisko: s(fd, 'stanowisko'), status: 'aktywny',
    }).onConflictDoNothing({ target: pracownicy.id }).returning({ id: pracownicy.id });
    if (p) {
      odswiezPracownikow();
      return { ok: `Dodano pracownika ${p.id}: ${imie} ${nazwisko}. PIN nadaj w tabeli poniżej.` };
    }
  }
  return { blad: 'Nie udało się przydzielić ID pracownika. Spróbuj ponownie.' };
}

export async function ustawPin(_: WynikPracownika, fd: FormData): Promise<WynikPracownika> {
  await wymagajBiura();
  const id = s(fd, 'id');
  const pin = s(fd, 'pin');
  const usun = fd.get('usun') === 'tak';
  if (!usun && !/^\d{4,8}$/.test(pin)) return { blad: 'PIN musi zawierać od 4 do 8 cyfr.' };
  const db = await getDb();
  const wynik = await db.transaction(async (tx): Promise<WynikPracownika> => {
    const [p] = await tx.select({ status: pracownicy.status }).from(pracownicy).where(eq(pracownicy.id, id)).for('update');
    if (!p) return { blad: 'Pracownik nie istnieje.' };
    if (!usun && !statusPozwalaNaLogowanie(p.status)) return { blad: 'Nie można nadać PIN-u pracownikowi nieaktywnemu.' };
    await tx.update(pracownicy).set({ pinHash: usun ? null : hashHasla(pin), bledneLogowania: 0, blokadaDo: null }).where(eq(pracownicy.id, id));
    await usunSesjePracownika(tx, id);
    return { ok: usun ? 'Usunięto PIN i wyłączono dostęp.' : 'Ustawiono PIN. Dotychczasowe sesje zostały wylogowane.' };
  });
  if (wynik.ok) odswiezPracownikow();
  return wynik;
}

export async function zapiszPracownika(_: WynikPracownika, fd: FormData): Promise<WynikPracownika> {
  await wymagajBiura();
  const id = s(fd, 'id'), status = s(fd, 'status');
  if (!STATUSY_PRACOWNIKOW.some((x) => x === status)) return { blad: 'Wybierz prawidłowy status pracownika.' };
  const db = await getDb();
  const dostep = statusPozwalaNaLogowanie(status);
  const wynik = await db.transaction(async (tx): Promise<WynikPracownika> => {
    const [p] = await tx.update(pracownicy).set({
      pseudonim: s(fd, 'pseudonim'), telefon: s(fd, 'telefon'), status, ...(!dostep ? { pinHash: null } : {}),
    }).where(eq(pracownicy.id, id)).returning({ id: pracownicy.id });
    if (!p) return { blad: 'Pracownik nie istnieje.' };
    if (!dostep) await usunSesjePracownika(tx, id);
    return { ok: dostep ? 'Zapisano dane pracownika.' : 'Zapisano. Usunięto PIN i wyłączono wszystkie sesje kierowcy.' };
  });
  if (wynik.ok) odswiezPracownikow();
  return wynik;
}

export async function zapiszPozycje(fd: FormData) {
  await wymagajBiura();
  const db = await getDb();
  const typ = s(fd, 'typ'), kod = s(fd, 'kod'), nazwa = s(fd, 'nazwa');
  if (!typ || !kod) return;
  await db.insert(slownik).values({ typ, kod, nazwa, kolejnosc: 999 }).onConflictDoUpdate({ target: [slownik.typ, slownik.kod], set: { nazwa, aktywny: fd.get('aktywny') !== 'nie' } });
  revalidatePath('/slowniki');
}

export async function usunPozycje(fd: FormData) {
  await wymagajBiura();
  const db = await getDb();
  await db.update(slownik).set({ aktywny: false }).where(and(eq(slownik.typ, s(fd, 'typ')), eq(slownik.kod, s(fd, 'kod'))));
  revalidatePath('/slowniki');
}

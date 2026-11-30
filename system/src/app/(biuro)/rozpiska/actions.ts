'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { eq, asc } from 'drizzle-orm';
import { getDb } from '@/db';
import type { Db } from '@/db/client';
import { rozpiski, rozpiskaPozycje } from '@/db/schema';
import { wymagajBiura } from '@/lib/auth';
import { daneDoEdytora, doWiersza } from '@/lib/rozpiska';
import { waliduj, type Wiersz } from '@/lib/rozpiska-walidacja';

const dataOk = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const odswiez = (data: string) => { revalidatePath('/rozpiska', 'layout'); revalidatePath('/kierowca'); void data; };

export async function utworzRozpiske(fd: FormData) {
  const u = await wymagajBiura();
  const data = String(fd.get('data') ?? '');
  const zrodlo = String(fd.get('zrodlo') ?? '');
  if (!dataOk(data)) return;
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [nowa] = await tx.insert(rozpiski).values({ data, zmienil: u.nazwa }).onConflictDoNothing().returning({ data: rozpiski.data });
    if (!nowa) return;
    if (dataOk(zrodlo)) {
      const stare = await tx.select().from(rozpiskaPozycje).where(eq(rozpiskaPozycje.data, zrodlo)).orderBy(asc(rozpiskaPozycje.sekcja), asc(rozpiskaPozycje.kolejnosc));
      if (stare.length) await tx.insert(rozpiskaPozycje).values(stare.map(({ id: _id, data: _d, ...r }) => ({ ...r, data })));
    }
  });
  odswiez(data);
  redirect(`/rozpiska?data=${data}`);
}

export type WynikZapisu = { ok?: boolean; blad?: string; problemy?: string[]; zapisano?: string };

function sprawdzWiersze(wiersze: unknown): Wiersz[] | null {
  if (!Array.isArray(wiersze)) return null;
  const id = (v: unknown) => (typeof v === 'string' && /^[PV]\d{3,}$/.test(v) ? v : null);
  return wiersze.map((w, i) => ({
    klucz: String(w?.klucz ?? i), sekcja: String(w?.sekcja ?? '').slice(0, 10), nazwa: String(w?.nazwa ?? '').slice(0, 60),
    pojazdId: id(w?.pojazdId), kierowcaId: id(w?.kierowcaId), pomocnicy: [0, 1, 2].map((k) => id(w?.pomocnicy?.[k])), uwagi: String(w?.uwagi ?? '').slice(0, 300),
  }));
}

async function bledyRozpiski(data: string, wiersze: Wiersz[], db: Db) {
  const d = await daneDoEdytora(data, db);
  const { problemy } = waliduj(data, wiersze, new Map(d.osoby.map((o) => [o.id, o])), new Map(d.pojazdy.map((p) => [p.id, p])), d.nieob, d.sekcjeBezAuta);
  return [...new Set(problemy.filter((p) => p.poziom === 'blad').map((p) => p.tekst))];
}

export async function zapiszRozpiske(data: string, json: string): Promise<WynikZapisu> {
  const u = await wymagajBiura();
  if (!dataOk(data)) return { blad: 'Nieprawidłowa data.' };
  let wiersze: Wiersz[] | null;
  try { wiersze = sprawdzWiersze(JSON.parse(json)); } catch { wiersze = null; }
  if (!wiersze) return { blad: 'Nieprawidłowe dane rozpiski.' };
  const db = await getDb();
  let wynik: WynikZapisu;
  try {
    wynik = await db.transaction(async (tx): Promise<WynikZapisu> => {
      await tx.insert(rozpiski).values({ data, zmienil: u.nazwa }).onConflictDoNothing();
      const [r] = await tx.select({ status: rozpiski.status }).from(rozpiski).where(eq(rozpiski.data, data)).for('update');
      if (!r) return { blad: 'Rozpiska została usunięta. Odśwież stronę.' };
      if (r.status === 'opublikowana') {
        const bledy = await bledyRozpiski(data, wiersze, tx);
        if (bledy.length) return { problemy: bledy };
      }
      await tx.update(rozpiski).set({ zmienil: u.nazwa, zmieniono: new Date() }).where(eq(rozpiski.data, data));
      await tx.delete(rozpiskaPozycje).where(eq(rozpiskaPozycje.data, data));
      const kol = new Map<string, number>();
      const rows = wiersze.map((w) => {
        const k = (kol.get(w.sekcja) ?? 0) + 1; kol.set(w.sekcja, k);
        return { data, sekcja: w.sekcja, kolejnosc: k, nazwa: w.nazwa, pojazdId: w.pojazdId, kierowcaId: w.kierowcaId, pomocnik1Id: w.pomocnicy[0], pomocnik2Id: w.pomocnicy[1], pomocnik3Id: w.pomocnicy[2], uwagi: w.uwagi };
      });
      if (rows.length) await tx.insert(rozpiskaPozycje).values(rows);
      return { ok: true };
    });
  } catch (e) {
    return { blad: `Nie udało się zapisać: ${e instanceof Error ? e.message.slice(0, 200) : 'błąd bazy'}` };
  }
  if (!wynik.ok) return wynik;
  odswiez(data);
  return { ok: true, zapisano: new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' }) };
}

/** Publikacja i zapis opublikowanej rozpiski wymagają braku błędów. */
export async function opublikuj(data: string): Promise<WynikZapisu> {
  const u = await wymagajBiura();
  if (!dataOk(data)) return { blad: 'Nieprawidłowa data.' };
  const db = await getDb();
  const wynik = await db.transaction(async (tx): Promise<WynikZapisu> => {
    const [r] = await tx.select({ data: rozpiski.data }).from(rozpiski).where(eq(rozpiski.data, data)).for('update');
    if (!r) return { blad: 'Najpierw zapisz rozpiskę.' };
    const pozycje = await tx.select().from(rozpiskaPozycje).where(eq(rozpiskaPozycje.data, data));
    const bledy = await bledyRozpiski(data, pozycje.map(doWiersza), tx);
    if (bledy.length) return { problemy: bledy };
    await tx.update(rozpiski).set({ status: 'opublikowana', opublikowal: u.nazwa, opublikowano: new Date() }).where(eq(rozpiski.data, data));
    return { ok: true };
  });
  if (wynik.ok) odswiez(data);
  return wynik;
}

export async function cofnijPublikacje(data: string) {
  await wymagajBiura();
  const db = await getDb();
  await db.update(rozpiski).set({ status: 'robocza' }).where(eq(rozpiski.data, data));
  odswiez(data);
}

export async function usunRozpiske(fd: FormData) {
  await wymagajBiura(true);
  const data = String(fd.get('data') ?? '');
  const db = await getDb();
  await db.delete(rozpiski).where(eq(rozpiski.data, data));
  odswiez(data);
  redirect(`/rozpiska?data=${data}`);
}

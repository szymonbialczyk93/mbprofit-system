'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { eq, asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { rozpiski, rozpiskaPozycje } from '@/db/schema';
import { wymagajBiura } from '@/lib/auth';
import { daneDoEdytora, pobierzRozpiske } from '@/lib/rozpiska';
import { waliduj, type Wiersz } from '@/lib/rozpiska-walidacja';

const dataOk = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const odswiez = (data: string) => { revalidatePath('/rozpiska', 'layout'); revalidatePath('/kierowca'); void data; };

export async function utworzRozpiske(fd: FormData) {
  const u = await wymagajBiura();
  const data = String(fd.get('data') ?? '');
  const zrodlo = String(fd.get('zrodlo') ?? '');
  if (!dataOk(data)) return;
  const db = await getDb();
  await db.insert(rozpiski).values({ data, zmienil: u.nazwa }).onConflictDoNothing();
  if (dataOk(zrodlo)) {
    const stare = await db.select().from(rozpiskaPozycje).where(eq(rozpiskaPozycje.data, zrodlo)).orderBy(asc(rozpiskaPozycje.sekcja), asc(rozpiskaPozycje.kolejnosc));
    if (stare.length) await db.insert(rozpiskaPozycje).values(stare.map(({ id: _id, data: _d, ...r }) => ({ ...r, data })));
  }
  odswiez(data);
  redirect(`/rozpiska?data=${data}`);
}

export type WynikZapisu = { ok?: boolean; blad?: string; problemy?: string[]; zapisano?: string };

function sprawdzWiersze(wiersze: unknown): Wiersz[] | null {
  if (!Array.isArray(wiersze)) return null;
  const id = (v: unknown) => (typeof v === 'string' && /^[PV]\d{3}$/.test(v) ? v : null);
  return wiersze.map((w, i) => ({
    klucz: String(w?.klucz ?? i), sekcja: String(w?.sekcja ?? '').slice(0, 10), nazwa: String(w?.nazwa ?? '').slice(0, 60),
    pojazdId: id(w?.pojazdId), kierowcaId: id(w?.kierowcaId), pomocnicy: [0, 1, 2].map((k) => id(w?.pomocnicy?.[k])), uwagi: String(w?.uwagi ?? '').slice(0, 300),
  }));
}

export async function zapiszRozpiske(data: string, json: string): Promise<WynikZapisu> {
  const u = await wymagajBiura();
  if (!dataOk(data)) return { blad: 'Nieprawidłowa data.' };
  let wiersze: Wiersz[] | null;
  try { wiersze = sprawdzWiersze(JSON.parse(json)); } catch { wiersze = null; }
  if (!wiersze) return { blad: 'Nieprawidłowe dane rozpiski.' };
  const db = await getDb();
  try {
    await db.transaction(async (tx) => {
      await tx.insert(rozpiski).values({ data, zmienil: u.nazwa }).onConflictDoUpdate({ target: rozpiski.data, set: { zmienil: u.nazwa, zmieniono: new Date() } });
      await tx.delete(rozpiskaPozycje).where(eq(rozpiskaPozycje.data, data));
      const kol = new Map<string, number>();
      const rows = wiersze.map((w) => {
        const k = (kol.get(w.sekcja) ?? 0) + 1; kol.set(w.sekcja, k);
        return { data, sekcja: w.sekcja, kolejnosc: k, nazwa: w.nazwa, pojazdId: w.pojazdId, kierowcaId: w.kierowcaId, pomocnik1Id: w.pomocnicy[0], pomocnik2Id: w.pomocnicy[1], pomocnik3Id: w.pomocnicy[2], uwagi: w.uwagi };
      });
      if (rows.length) await tx.insert(rozpiskaPozycje).values(rows);
    });
  } catch (e) {
    return { blad: `Nie udało się zapisać: ${e instanceof Error ? e.message.slice(0, 200) : 'błąd bazy'}` };
  }
  odswiez(data);
  return { ok: true, zapisano: new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' }) };
}

/** Publikacja: rozpiska widoczna w telefonach. Błędy (np. osoba na urlopie, auto w serwisie) blokują, chyba że „mimo to”. */
export async function opublikuj(data: string, mimo: boolean): Promise<WynikZapisu> {
  const u = await wymagajBiura();
  const r = await pobierzRozpiske(data);
  if (!r) return { blad: 'Najpierw zapisz rozpiskę.' };
  const d = await daneDoEdytora(data);
  const { problemy } = waliduj(data, r.wiersze, new Map(d.osoby.map((o) => [o.id, o])), new Map(d.pojazdy.map((p) => [p.id, p])), d.nieob);
  const bledy = [...new Set(problemy.filter((p) => p.poziom === 'blad').map((p) => p.tekst))];
  if (bledy.length && !mimo) return { problemy: bledy };
  const db = await getDb();
  await db.update(rozpiski).set({ status: 'opublikowana', opublikowal: u.nazwa, opublikowano: new Date() }).where(eq(rozpiski.data, data));
  odswiez(data);
  return { ok: true };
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

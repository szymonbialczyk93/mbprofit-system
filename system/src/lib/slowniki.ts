import 'server-only';
import { asc, eq, and, inArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { slownik, brygadyMpo, pracownicy } from '@/db/schema';
import { nieobecniDnia, porzadekOsob } from './urlopy';
import { dzisISO } from './zgloszenia';

export type Pozycja = { kod: string; nazwa: string };
export type Slowniki = Record<'sektor' | 'typ_deklaracji' | 'zrodlo' | 'kategoria' | 'powod' | 'rodzaj' | 'dyspozytor', Pozycja[]>;

export async function pobierzSlowniki(): Promise<Slowniki> {
  const db = await getDb();
  const rows = await db.select().from(slownik).where(eq(slownik.aktywny, true)).orderBy(asc(slownik.kolejnosc));
  const out = { sektor: [], typ_deklaracji: [], zrodlo: [], kategoria: [], powod: [], rodzaj: [], dyspozytor: [] } as Slowniki;
  for (const r of rows) (out[r.typ as keyof Slowniki] ??= []).push({ kod: r.kod, nazwa: r.nazwa || r.kod });
  return out;
}

export const nazwaZ = (lista: Pozycja[], kod: string) => lista.find((p) => p.kod === kod)?.nazwa ?? kod;

export async function pobierzBrygadyMpo() {
  const db = await getDb();
  return (await db.select({ kod: brygadyMpo.kod }).from(brygadyMpo).where(eq(brygadyMpo.aktywna, true))).map((b) => b.kod)
    .sort((a, b) => a.replace(/\d+/, '').localeCompare(b.replace(/\d+/, '')) || parseInt(a) - parseInt(b));
}

/** Aktywni pracownicy, którym można przekazać zgłoszenie */
export async function pobierzKierowcow() {
  const db = await getDb();
  const rows = await db.select({ id: pracownicy.id, imie: pracownicy.imie, nazwisko: pracownicy.nazwisko, pseudonim: pracownicy.pseudonim, pinHash: pracownicy.pinHash })
    .from(pracownicy).where(and(inArray(pracownicy.status, ['aktywny', 'do_wyjasnienia'])));
  const nieob = await nieobecniDnia(dzisISO());
  return rows.sort(porzadekOsob).map((p) => ({ id: p.id, etykieta: etykietaPracownika(p) + (nieob.has(p.id) ? ` — DZIŚ NIEOBECNY (${nieob.get(p.id)})` : ''), maPin: !!p.pinHash }));
}

export const etykietaPracownika = (p: { imie: string; nazwisko: string; pseudonim: string }) =>
  `${p.nazwisko} ${p.imie}`.trim() + (p.pseudonim ? ` (${p.pseudonim})` : '') || p.pseudonim;

import 'server-only';
import { and, eq, gte, lte, inArray, ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import type { Db } from '@/db/client';
import { nieobecnosci, limityUrlopow, pracownicy } from '@/db/schema';
import { dniRobocze, dniRoboczeWRoku } from './dni-robocze';

export const TYPY_NIEOBECNOSCI = [
  { kod: 'U', nazwa: 'Urlop wypoczynkowy', zLimitu: true, kolor: 'bg-emerald-500', jasny: 'bg-emerald-100 text-emerald-900' },
  { kod: 'UZ', nazwa: 'Urlop na żądanie', zLimitu: true, kolor: 'bg-teal-600', jasny: 'bg-teal-100 text-teal-900' },
  { kod: 'L4', nazwa: 'Zwolnienie lekarskie (L4)', zLimitu: false, kolor: 'bg-rose-500', jasny: 'bg-rose-100 text-rose-900' },
  { kod: 'X', nazwa: 'Nieobecność nagła', zLimitu: false, kolor: 'bg-orange-500', jasny: 'bg-orange-100 text-orange-900' },
  { kod: 'UB', nazwa: 'Urlop bezpłatny', zLimitu: false, kolor: 'bg-slate-500', jasny: 'bg-slate-200 text-slate-900' },
  { kod: 'O', nazwa: 'Inna usprawiedliwiona (okolicznościowy, opieka)', zLimitu: false, kolor: 'bg-violet-500', jasny: 'bg-violet-100 text-violet-900' },
] as const;
export const typNieob = (kod: string) => TYPY_NIEOBECNOSCI.find((t) => t.kod === kod) ?? { kod, nazwa: kod, zLimitu: false, kolor: 'bg-zinc-500', jasny: 'bg-zinc-100 text-zinc-800' };
export const TYPY_Z_LIMITU = TYPY_NIEOBECNOSCI.filter((t) => t.zLimitu).map((t) => t.kod) as string[];
export const AKTYWNE_STATUSY = ['wniosek', 'zatwierdzony'];
export const STATUS_NIEOB: Record<string, { nazwa: string; kolor: string }> = {
  wniosek: { nazwa: 'Wniosek', kolor: 'bg-amber-100 text-amber-800' },
  zatwierdzony: { nazwa: 'Zatwierdzony', kolor: 'bg-emerald-100 text-emerald-800' },
  odrzucony: { nazwa: 'Odrzucony', kolor: 'bg-rose-100 text-rose-800' },
  anulowany: { nazwa: 'Anulowany', kolor: 'bg-zinc-200 text-zinc-700' },
};
export const MAX_NA_ZADANIE = 4; // art. 167² Kodeksu pracy

export type Saldo = { rok: number; przysluguje: number | null; zalegle: number; wykorzystane: number; zaplanowane: number; naZadanie: number; pozostalo: number | null };

/** Saldo urlopu w roku: wykorzystane (zatwierdzone) i zaplanowane (wnioski) dni U+UZ */
export async function saldo(pracownikId: string, rok: number, pominId?: number): Promise<Saldo> {
  const db = await getDb();
  const [lim] = await db.select().from(limityUrlopow).where(and(eq(limityUrlopow.pracownikId, pracownikId), eq(limityUrlopow.rok, rok)));
  const lista = await db.select().from(nieobecnosci).where(and(
    eq(nieobecnosci.pracownikId, pracownikId), inArray(nieobecnosci.typ, TYPY_Z_LIMITU), inArray(nieobecnosci.status, AKTYWNE_STATUSY),
    lte(nieobecnosci.od, `${rok}-12-31`), gte(nieobecnosci.do, `${rok}-01-01`), pominId ? ne(nieobecnosci.id, pominId) : undefined,
  ));
  let wykorzystane = 0, zaplanowane = 0, naZadanie = 0;
  for (const n of lista) {
    const d = dniRoboczeWRoku(n.od, n.do, rok);
    if (n.status === 'zatwierdzony') wykorzystane += d; else zaplanowane += d;
    if (n.typ === 'UZ') naZadanie += d;
  }
  const przysluguje = lim ? lim.przysluguje : null;
  const zalegle = lim?.zalegle ?? 0;
  return { rok, przysluguje, zalegle, wykorzystane, zaplanowane, naZadanie, pozostalo: przysluguje === null ? null : przysluguje + zalegle - wykorzystane - zaplanowane };
}

export type Sprawdzenie = { bledy: string[]; ostrzezenia: string[]; dni: number };

/** Walidacja nowego wpisu: daty, nakładanie się z innymi nieobecnościami, limit urlopu, limit urlopu na żądanie */
export async function sprawdzNieobecnosc(p: { pracownikId: string; typ: string; od: string; do: string; pominId?: number }): Promise<Sprawdzenie> {
  const bledy: string[] = [], ostrzezenia: string[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.od) || !/^\d{4}-\d{2}-\d{2}$/.test(p.do)) return { bledy: ['Podaj daty od i do.'], ostrzezenia, dni: 0 };
  if (p.do < p.od) return { bledy: ['Data „do” jest wcześniejsza niż „od”.'], ostrzezenia, dni: 0 };
  const dni = dniRobocze(p.od, p.do);
  if (dni === 0 && TYPY_Z_LIMITU.includes(p.typ)) bledy.push('W wybranym okresie nie ma dni roboczych.');
  const db = await getDb();
  const kolizje = await db.select().from(nieobecnosci).where(and(
    eq(nieobecnosci.pracownikId, p.pracownikId), inArray(nieobecnosci.status, AKTYWNE_STATUSY),
    lte(nieobecnosci.od, p.do), gte(nieobecnosci.do, p.od), p.pominId ? ne(nieobecnosci.id, p.pominId) : undefined,
  ));
  for (const k of kolizje) bledy.push(`Nakłada się z: ${typNieob(k.typ).nazwa} ${k.od} – ${k.do} (${STATUS_NIEOB[k.status]?.nazwa.toLowerCase()}).`);
  if (TYPY_Z_LIMITU.includes(p.typ)) {
    for (const rok of new Set([Number(p.od.slice(0, 4)), Number(p.do.slice(0, 4))])) {
      const s = await saldo(p.pracownikId, rok, p.pominId);
      const teraz = dniRoboczeWRoku(p.od, p.do, rok);
      if (s.pozostalo === null) ostrzezenia.push(`Brak wpisanego wymiaru urlopu na ${rok} r. — nie można sprawdzić salda.`);
      else if (teraz > s.pozostalo) ostrzezenia.push(`Przekroczenie limitu ${rok}: zostało ${s.pozostalo} dni, wniosek na ${teraz}.`);
      if (p.typ === 'UZ' && s.naZadanie + teraz > MAX_NA_ZADANIE) ostrzezenia.push(`Urlop na żądanie: ${s.naZadanie + teraz} z ${MAX_NA_ZADANIE} dni w ${rok} r.`);
    }
  }
  return { bledy, ostrzezenia, dni };
}

/** Nieobecności (wnioski i zatwierdzone) w okresie — do kalendarza i rozpiski */
export async function nieobecnosciWOkresie(od: string, doD: string, polaczenie?: Db) {
  const db = polaczenie ?? await getDb();
  return db.select().from(nieobecnosci).where(and(inArray(nieobecnosci.status, AKTYWNE_STATUSY), lte(nieobecnosci.od, doD), gte(nieobecnosci.do, od)));
}

/** Kto jest dziś nieobecny (pracownik_id → typ) */
export async function nieobecniDnia(dzien: string): Promise<Map<string, string>> {
  const lista = await nieobecnosciWOkresie(dzien, dzien);
  return new Map(lista.filter((n) => n.status === 'zatwierdzony' || n.typ === 'L4' || n.typ === 'X').map((n) => [n.pracownikId, n.typ]));
}

export async function liczbaWnioskow() {
  const db = await getDb();
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(nieobecnosci).where(eq(nieobecnosci.status, 'wniosek'));
  return r.n;
}

export async function aktywniPracownicy(polaczenie?: Db) {
  const db = polaczenie ?? await getDb();
  const rows = await db.select({ id: pracownicy.id, imie: pracownicy.imie, nazwisko: pracownicy.nazwisko, pseudonim: pracownicy.pseudonim, stanowisko: pracownicy.stanowisko, status: pracownicy.status })
    .from(pracownicy).where(inArray(pracownicy.status, ['aktywny', 'do_wyjasnienia']));
  return rows.sort(porzadekOsob);
}

/** Polski porządek alfabetyczny; osoby bez nazwiska (tylko pseudonim) na końcu */
export const porzadekOsob = (a: { nazwisko: string; imie: string; pseudonim: string }, b: { nazwisko: string; imie: string; pseudonim: string }) =>
  (!a.nazwisko ? 1 : 0) - (!b.nazwisko ? 1 : 0) || `${a.nazwisko} ${a.imie} ${a.pseudonim}`.localeCompare(`${b.nazwisko} ${b.imie} ${b.pseudonim}`, 'pl');

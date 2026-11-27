import 'server-only';
import { and, eq, inArray, ilike, or, gte, lte, lt, isNull, desc, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import { zgloszenia, zdarzenia, pracownicy } from '@/db/schema';
import { OTWARTE } from './kategorie';

export type Filtry = {
  widok?: string; odbiorca?: string; sektor?: string; kategoria?: string; q?: string; od?: string; do?: string; strona?: string; kierowca?: string;
};
export const NA_STRONE = 50;

/** Zaległe = otwarte i po terminie (gdy brak terminu: przyjęte ponad 2 dni temu) */
export const warunekZalegle = (): SQL =>
  and(inArray(zgloszenia.status, OTWARTE), or(lt(zgloszenia.termin, sql`current_date`), and(isNull(zgloszenia.termin), lt(zgloszenia.dataPrzyjecia, sql`now() - interval '2 days'`))))!;

export function warunki(f: Filtry): SQL | undefined {
  const w: (SQL | undefined)[] = [];
  const widok = f.widok || 'otwarte';
  if (widok === 'otwarte') w.push(inArray(zgloszenia.status, OTWARTE));
  else if (widok === 'zalegle') w.push(warunekZalegle());
  else if (widok !== 'wszystkie') w.push(eq(zgloszenia.status, widok));
  if (f.odbiorca) w.push(eq(zgloszenia.odbiorcaTyp, f.odbiorca));
  if (f.sektor) w.push(eq(zgloszenia.sektor, f.sektor));
  if (f.kategoria) w.push(eq(zgloszenia.kategoria, f.kategoria));
  if (f.kierowca) w.push(eq(zgloszenia.kierowcaId, f.kierowca));
  if (f.od) w.push(gte(zgloszenia.dataPrzyjecia, new Date(f.od)));
  if (f.do) w.push(lte(zgloszenia.dataPrzyjecia, new Date(`${f.do}T23:59:59`)));
  const q = (f.q ?? '').trim();
  if (q) {
    const m = q.match(/^(\d+)(?:\/(\d{4}))?$/);
    const like = `%${q}%`;
    w.push(or(
      ilike(zgloszenia.ulica, like), ilike(zgloszenia.opis, like), ilike(zgloszenia.uwagi, like), ilike(zgloszenia.odbiorcaKod, like),
      ilike(sql`${zgloszenia.ulica} || ' ' || ${zgloszenia.numer}`, like),
      ...(m ? [and(eq(zgloszenia.nr, Number(m[1])), m[2] ? eq(zgloszenia.rok, Number(m[2])) : undefined)] : []),
    ));
  }
  return w.length ? and(...w) : undefined;
}

export async function listaZgloszen(f: Filtry) {
  const db = await getDb();
  const strona = Math.max(1, Number(f.strona) || 1);
  const where = warunki(f);
  const rows = await db.select({
    z: zgloszenia, kImie: pracownicy.imie, kNazwisko: pracownicy.nazwisko, kPseudo: pracownicy.pseudonim,
  }).from(zgloszenia).leftJoin(pracownicy, eq(pracownicy.id, zgloszenia.kierowcaId))
    .where(where).orderBy(desc(zgloszenia.dataPrzyjecia), desc(zgloszenia.id)).limit(NA_STRONE).offset((strona - 1) * NA_STRONE);
  const [{ ile }] = await db.select({ ile: sql<number>`count(*)::int` }).from(zgloszenia).where(where);
  return { rows, ile, strona };
}

export async function licznikiWidokow() {
  const db = await getDb();
  const [r] = await db.select({
    otwarte: sql<number>`count(*) filter (where ${inArray(zgloszenia.status, OTWARTE)})::int`,
    zalegle: sql<number>`count(*) filter (where ${warunekZalegle()})::int`,
    nowe: sql<number>`count(*) filter (where ${eq(zgloszenia.status, 'nowe')})::int`,
  }).from(zgloszenia);
  return r;
}

export async function dodajZdarzenie(zgloszenieId: number, kto: string, typ: string, opis = '') {
  const db = await getDb();
  await db.insert(zdarzenia).values({ zgloszenieId, kto, typ, opis });
}

/** Kolejny numer w roku (unikalny indeks rok+nr chroni przed duplikatem) */
export async function kolejnyNumer(rok: number) {
  const db = await getDb();
  const [r] = await db.select({ max: sql<number>`coalesce(max(${zgloszenia.nr}), 0)::int` }).from(zgloszenia).where(eq(zgloszenia.rok, rok));
  return r.max + 1;
}

export const dniOd = (d: Date) => Math.floor((Date.now() - d.getTime()) / 864e5);
export const fmtData = (d: Date | string | null) => {
  if (!d) return '';
  const x = typeof d === 'string' ? new Date(d) : d;
  return x.toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Warsaw' });
};
export const fmtDataCzas = (d: Date) => d.toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' });
export const dzisISO = (plusDni = 0) => new Date(Date.now() + plusDni * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' });

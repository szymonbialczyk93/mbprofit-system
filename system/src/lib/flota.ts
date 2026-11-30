import 'server-only';
import { and, eq, ne, sql, inArray, notInArray, desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { pojazdy, pojazdyTerminy, usterki } from '@/db/schema';
import { dzisISO } from './zgloszenia';

export const TYPY_TERMINOW = [
  { kod: 'BT', nazwa: 'Badanie techniczne' }, { kod: 'OC', nazwa: 'Ubezpieczenie OC' }, { kod: 'AC', nazwa: 'Ubezpieczenie AC' },
  { kod: 'LEASING', nazwa: 'Leasing / umowa' }, { kod: 'TACHO', nazwa: 'Legalizacja tachografu' }, { kod: 'UDT', nazwa: 'Dozór UDT' },
  { kod: 'INNE', nazwa: 'Inny termin' },
] as const;
export const nazwaTerminu = (k: string) => TYPY_TERMINOW.find((t) => t.kod === k)?.nazwa ?? k;

export const KATEGORIE_NAPRAW = [
  { kod: 'serwis_okresowy', nazwa: 'Serwis okresowy (olej, filtry)' }, { kod: 'naprawa', nazwa: 'Naprawa mechaniczna' },
  { kod: 'zabudowa', nazwa: 'Zabudowa / śmieciarka / hydraulika' }, { kod: 'opony', nazwa: 'Opony' }, { kod: 'blacharka', nazwa: 'Blacharka / szkoda' },
  { kod: 'elektryka', nazwa: 'Elektryka' }, { kod: 'inne', nazwa: 'Inne' },
];
export const nazwaKategorii = (k: string) => KATEGORIE_NAPRAW.find((x) => x.kod === k)?.nazwa ?? k;

export const STATUSY_POJAZDU = [
  { kod: 'aktywny', nazwa: 'Aktywny', kolor: 'bg-emerald-100 text-emerald-800' }, { kod: 'serwis', nazwa: 'W serwisie', kolor: 'bg-amber-100 text-amber-800' },
  { kod: 'nieczynny', nazwa: 'Nieczynny', kolor: 'bg-rose-100 text-rose-800' }, { kod: 'do_rejestracji', nazwa: 'Do rejestracji', kolor: 'bg-sky-100 text-sky-800' },
  { kod: 'do_odbioru', nazwa: 'Do odbioru', kolor: 'bg-sky-100 text-sky-800' }, { kod: 'sprzedany', nazwa: 'Sprzedany', kolor: 'bg-zinc-200 text-zinc-600' },
  { kod: 'wycofany', nazwa: 'Wycofany', kolor: 'bg-zinc-200 text-zinc-600' },
  { kod: 'prywatny', nazwa: 'Prywatny', kolor: 'bg-violet-100 text-violet-800' },
];
/** Status ustawiany tylko przez administratora: auto widzą wyłącznie administrator i serwisy */
export const STATUS_PRYWATNY = 'prywatny';
export const statusPojazdu = (k: string) => STATUSY_POJAZDU.find((s) => s.kod === k) ?? { kod: k, nazwa: k, kolor: 'bg-zinc-100 text-zinc-700' };
export const POZA_FLOTA = ['sprzedany', 'wycofany'];

export const STATUSY_USTEREK = [
  { kod: 'nowa', nazwa: 'Nowa', kolor: 'bg-rose-100 text-rose-800' }, { kod: 'w_naprawie', nazwa: 'W naprawie', kolor: 'bg-amber-100 text-amber-800' },
  { kod: 'usunieta', nazwa: 'Usunięta', kolor: 'bg-emerald-100 text-emerald-800' }, { kod: 'odrzucona', nazwa: 'Odrzucona', kolor: 'bg-zinc-200 text-zinc-600' },
];
export const statusUsterki = (k: string) => STATUSY_USTEREK.find((s) => s.kod === k) ?? STATUSY_USTEREK[0];
export const OTWARTE_USTERKI = ['nowa', 'w_naprawie'];

/** Stan terminu względem dziś: przeterminowany / ≤ 30 dni / ok */
export function stanTerminu(dataDo: string | null, dzis = dzisISO()) {
  if (!dataDo) return { kod: 'brak', tekst: 'brak daty', kolor: 'text-zinc-400' };
  const dni = Math.round((Date.parse(dataDo) - Date.parse(dzis)) / 864e5);
  if (dni < 0) return { kod: 'po', tekst: `${-dni} dni po terminie`, kolor: 'text-rose-700 font-semibold', dni };
  if (dni <= 30) return { kod: 'wkrotce', tekst: dni === 0 ? 'dziś' : `za ${dni} dni`, kolor: 'text-amber-700 font-medium', dni };
  return { kod: 'ok', tekst: `za ${dni} dni`, kolor: 'text-zinc-600', dni };
}

/** Aktualny (najpóźniejszy) termin danego typu dla każdego pojazdu */
export async function aktualneTerminy() {
  const db = await getDb();
  const r = (await db.execute(sql`
    select distinct on (pojazd_id, typ) id, pojazd_id, typ, data_do, firma, numer
    from pojazdy_terminy order by pojazd_id, typ, data_do desc`)) as unknown as { rows: { id: number; pojazd_id: string; typ: string; data_do: string; firma: string; numer: string }[] };
  return r.rows.map((x) => ({ ...x, data_do: typeof x.data_do === 'string' ? x.data_do : new Date(x.data_do).toISOString().slice(0, 10) }));
}

/** Kolumny data_badania / data_oc w pojazdach (używane przez rozpiskę) = najpóźniejszy termin BT / OC */
export async function synchronizujPojazd(pojazdId: string) {
  const db = await getDb();
  const ost = async (typ: string) => (await db.select().from(pojazdyTerminy).where(and(eq(pojazdyTerminy.pojazdId, pojazdId), eq(pojazdyTerminy.typ, typ))).orderBy(desc(pojazdyTerminy.dataDo)).limit(1))[0];
  const [bt, oc] = await Promise.all([ost('BT'), ost('OC')]);
  await db.update(pojazdy).set({ dataBadania: bt?.dataDo ?? null, dataOc: oc?.dataDo ?? null, ...(oc?.firma ? { ubezpieczyciel: oc.firma } : {}) }).where(eq(pojazdy.id, pojazdId));
}

/** Warunek widoczności pojazdu dla biura: ukryte i prywatne widzi tylko administrator */
export const widocznePojazdy = (zUkrytymi: boolean) => (zUkrytymi ? undefined : and(eq(pojazdy.ukryty, false), ne(pojazdy.status, STATUS_PRYWATNY)));
/** Pojazd tylko dla administratora (ukryty albo prywatny) — dyspozytorzy, kierowcy, rozpiska i przypomnienia go nie widzą */
export const tylkoDlaAdmina = (p: { ukryty: boolean; status: string }) => p.ukryty || p.status === STATUS_PRYWATNY;

/** Terminy do przypomnienia: przeterminowane i kończące się w ciągu `dni` (tylko pojazdy we flocie; ukryte — tylko dla administratora) */
export async function terminyDoPrzypomnienia(dni = 30, zUkrytymi = false) {
  const db = await getDb();
  const [aktualne, auta] = await Promise.all([aktualneTerminy(), db.select().from(pojazdy).where(and(notInArray(pojazdy.status, POZA_FLOTA), widocznePojazdy(zUkrytymi)))]);
  const mapa = new Map(auta.map((a) => [a.id, a]));
  const granica = dzisISO(dni);
  return aktualne.filter((t) => mapa.has(t.pojazd_id) && t.data_do <= granica)
    .map((t) => ({ ...t, pojazd: mapa.get(t.pojazd_id)!, stan: stanTerminu(t.data_do) }))
    .sort((a, b) => a.data_do.localeCompare(b.data_do));
}

/** Liczniki do menu: terminy po czasie + w 14 dni, otwarte usterki (pilne osobno) */
export async function licznikiFloty(zUkrytymi = false) {
  const db = await getDb();
  const terminy = await terminyDoPrzypomnienia(14, zUkrytymi);
  const [u] = await db.select({ otwarte: sql<number>`count(*)::int`, pilne: sql<number>`count(*) filter (where ${usterki.pilne})::int` })
    .from(usterki).innerJoin(pojazdy, eq(pojazdy.id, usterki.pojazdId))
    .where(and(inArray(usterki.status, OTWARTE_USTERKI), notInArray(pojazdy.status, POZA_FLOTA), widocznePojazdy(zUkrytymi)));
  return { terminy: terminy.length, poTerminie: terminy.filter((t) => t.stan.kod === 'po').length, usterki: u.otwarte, pilne: u.pilne };
}

export const zl = (v: number | string | null | undefined) =>
  v === null || v === undefined || v === '' ? '' : `${Number(v).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;

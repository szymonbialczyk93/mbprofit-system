import 'server-only';
import { and, asc, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import type { Db } from '@/db/client';
import { rozpiski, rozpiskaPozycje, pojazdy, pracownicy, usterki, rozpiskaSekcje } from '@/db/schema';
import { aktywniPracownicy, nieobecnosciWOkresie } from './urlopy';
import type { Wiersz, OsobaInfo, PojazdInfo, NieobInfo } from './rozpiska-walidacja';
import { aktualneDokumenty } from './dokumenty';
import { przegladyPojazdow } from './przeglady';
import { nazwaPrzegladu } from './przeglady-stan';
import { DOKUMENTY_BLOKUJACE, wymagaEtoll } from './dokumenty-kierowcow';

export type Sekcja = { kod: string; nazwa: string; kolejnosc: number; bezAuta: boolean; aktywna: boolean };
/** Sekcje startowe — używane, dopóki biuro nie zmieni listy sekcji (wtedy zapisują się w tabeli rozpiska_sekcje) */
export const SEKCJE_DOMYSLNE: Sekcja[] = [
  ['P', 'Pojemniki'], ['S', 'Śmieciarki'], ['W', 'Worki szkło'], ['BIO', 'Worki bio'], ['N', 'Niepołomice'], ['K', 'Kłaj'], ['B', 'Baza', true], ['I', 'Inne zespoły', true],
].map(([kod, nazwa, bezAuta], i) => ({ kod: kod as string, nazwa: nazwa as string, kolejnosc: i + 1, bezAuta: !!bezAuta, aktywna: true }));

/** Sekcje rozpiski w kolejności (z bazy albo domyślne) */
export async function pobierzSekcje(polaczenie?: Db): Promise<Sekcja[]> {
  const db = polaczenie ?? await getDb();
  const lista = await db.select().from(rozpiskaSekcje).orderBy(asc(rozpiskaSekcje.kolejnosc), asc(rozpiskaSekcje.kod));
  return lista.length ? lista : SEKCJE_DOMYSLNE;
}

export async function pobierzRozpiske(data: string) {
  const db = await getDb();
  const [r] = await db.select().from(rozpiski).where(eq(rozpiski.data, data));
  if (!r) return null;
  const poz = await db.select().from(rozpiskaPozycje).where(eq(rozpiskaPozycje.data, data)).orderBy(asc(rozpiskaPozycje.sekcja), asc(rozpiskaPozycje.kolejnosc));
  return { ...r, wiersze: poz.map(doWiersza) };
}

export const doWiersza = (p: typeof rozpiskaPozycje.$inferSelect): Wiersz => ({
  klucz: `w${p.id}`, sekcja: p.sekcja, nazwa: p.nazwa, pojazdId: p.pojazdId, kierowcaId: p.kierowcaId,
  pomocnicy: [p.pomocnik1Id, p.pomocnik2Id, p.pomocnik3Id], uwagi: p.uwagi,
});

/** Ostatnia rozpiska przed datą (do skopiowania) */
export async function poprzedniaRozpiska(data: string) {
  const db = await getDb();
  const [r] = await db.select({ data: rozpiski.data }).from(rozpiski).where(lt(rozpiski.data, data)).orderBy(desc(rozpiski.data)).limit(1);
  return r?.data ?? null;
}

export async function listaRozpisek(limit = 14) {
  const db = await getDb();
  return db.select({ data: rozpiski.data, status: rozpiski.status, ile: sql<number>`(select count(*)::int from rozpiska_pozycje p where p.data = ${rozpiski.data})` })
    .from(rozpiski).orderBy(desc(rozpiski.data)).limit(limit);
}

/** Wszystko, czego edytor potrzebuje do walidacji na żywo */
export async function daneDoEdytora(data: string, polaczenie?: Db) {
  const db = polaczenie ?? await getDb();
  const [ludzie, auta, nieob, pilne, dokumenty, przeglady, sekcje] = await Promise.all([
    aktywniPracownicy(db),
    db.select().from(pojazdy).where(and(inArray(pojazdy.status, ['aktywny', 'serwis', 'nieczynny', 'do_rejestracji', 'do_odbioru']), eq(pojazdy.ukryty, false))).orderBy(asc(pojazdy.nrRej)),
    nieobecnosciWOkresie(data, data, db),
    db.select({ pojazdId: usterki.pojazdId, opis: usterki.opis }).from(usterki).where(and(eq(usterki.pilne, true), inArray(usterki.status, ['nowa', 'w_naprawie']))),
    aktualneDokumenty(),
    przegladyPojazdow(),
    pobierzSekcje(db),
  ]);
  const pilnaUsterka = new Map(pilne.map((u) => [u.pojazdId, u.opis]));
  const osoby: OsobaInfo[] = ludzie.map((p) => ({
    id: p.id, stanowisko: p.stanowisko,
    dokumenty: dokumenty.filter((d) => d.pracownikId === p.id && DOKUMENTY_BLOKUJACE.includes(d.typ)).map((d) => ({ typ: d.typ, dataDo: d.dataDo })),
    etykieta: p.pseudonim ? `${p.pseudonim} — ${p.nazwisko} ${p.imie}`.trim() : `${p.nazwisko} ${p.imie}`.trim(),
  }));
  const pojazdyInfo: PojazdInfo[] = auta.filter((a) => a.nrRej).map((a) => ({ id: a.id, nrRej: a.nrRej, opis: `${a.marka} ${a.model}`.trim(), status: a.status, dataBadania: a.dataBadania, dataOc: a.dataOc, usterkaPilna: pilnaUsterka.get(a.id),
    przegladyPo: (przeglady.get(a.id) ?? []).filter((x) => x.stan?.kod === 'po').map((x) => nazwaPrzegladu(x.typ).toLowerCase()),
    brakEtoll: !a.etollTyp && wymagaEtoll(a) === 'tak' }));
  const n: NieobInfo = {};
  for (const x of nieob) n[x.pracownikId] = { typ: x.typ, status: x.status, od: x.od, do: x.do };
  return { osoby, pojazdy: pojazdyInfo, nieob: n, sekcjeBezAuta: sekcje.filter((s) => s.bezAuta).map((s) => s.kod) };
}

/** Rozpiski (opublikowane) dla kierowcy: dziś i jutro */
export async function przydzialyKierowcy(pracownikId: string, daty: string[]) {
  const db = await getDb();
  const poz = await db.select({ p: rozpiskaPozycje, status: rozpiski.status }).from(rozpiskaPozycje)
    .innerJoin(rozpiski, eq(rozpiski.data, rozpiskaPozycje.data))
    .where(and(inArray(rozpiskaPozycje.data, daty), eq(rozpiski.status, 'opublikowana')));
  const moje = poz.filter(({ p }) => [p.kierowcaId, p.pomocnik1Id, p.pomocnik2Id, p.pomocnik3Id].includes(pracownikId));
  const ids = new Set(moje.flatMap(({ p }) => [p.kierowcaId, p.pomocnik1Id, p.pomocnik2Id, p.pomocnik3Id].filter(Boolean) as string[]));
  const autaIds = moje.map(({ p }) => p.pojazdId).filter(Boolean) as string[];
  const [ludzie, auta] = await Promise.all([
    ids.size ? db.select().from(pracownicy).where(inArray(pracownicy.id, [...ids])) : [],
    autaIds.length ? db.select().from(pojazdy).where(inArray(pojazdy.id, autaIds)) : [],
  ]);
  const sekcje = await pobierzSekcje(db);
  const imie = (id: string | null) => { const o = ludzie.find((l) => l.id === id); return o ? (o.pseudonim || `${o.imie} ${o.nazwisko}`) : ''; };
  return moje.map(({ p }) => ({
    data: p.data, sekcja: sekcje.find((s) => s.kod === p.sekcja)?.nazwa ?? p.sekcja, nazwa: p.nazwa, uwagi: p.uwagi,
    auto: auta.find((a) => a.id === p.pojazdId)?.nrRej ?? '', kierowca: imie(p.kierowcaId), jaKierowca: p.kierowcaId === pracownikId,
    zespol: [p.kierowcaId, p.pomocnik1Id, p.pomocnik2Id, p.pomocnik3Id].filter((x) => x && x !== pracownikId).map(imie),
  }));
}

'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { pojazdy, pojazdyTerminy, naprawy, usterki, pojazdyPliki, pojazdyPrzeglady } from '@/db/schema';
import { wymagajBiura } from '@/lib/auth';
import { synchronizujPojazd, TYPY_TERMINOW, OTWARTE_USTERKI, STATUS_PRYWATNY } from '@/lib/flota';
import { zapiszPlik } from '@/lib/pliki';
import { przyjmijDoSerwisu, potwierdzOdbior, otwarteWizyty } from '@/lib/serwis';
import { TYPY_PRZEGLADOW, czynnosciZTekstu } from '@/lib/przeglady-stan';
import { TYPY_ETOLL } from '@/lib/dokumenty-kierowcow';

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const data = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const kwota = (v: string) => { const n = Number(v.replace(/\s/g, '').replace(',', '.')); return v && Number.isFinite(n) ? n.toFixed(2) : null; };
const liczba = (v: string) => { const n = parseInt(v.replace(/\D/g, ''), 10); return Number.isFinite(n) ? n : null; };
export type Wynik = { blad?: string; ok?: string };
const odswiez = (id?: string) => { revalidatePath('/flota', 'layout'); if (id) revalidatePath(`/flota/${id}`); revalidatePath('/rozpiska'); };

export async function zapiszDanePojazdu(_: Wynik, fd: FormData): Promise<Wynik> {
  const u = await wymagajBiura();
  const id = s(fd, 'id');
  const nrRej = s(fd, 'nr_rej').toUpperCase().replace(/\s+/g, ' ');
  const db = await getDb();
  const przebieg = liczba(s(fd, 'przebieg'));
  const [stary] = await db.select().from(pojazdy).where(eq(pojazdy.id, id));
  if (!stary || (u.rola !== 'admin' && (stary.ukryty || stary.status === STATUS_PRYWATNY))) return { blad: 'Brak dostępu do tego pojazdu.' };
  // status „prywatny” ustawia i zdejmuje tylko administrator
  let status = s(fd, 'status') || 'aktywny';
  if (u.rola !== 'admin' && status === STATUS_PRYWATNY) status = stary.status;
  await db.update(pojazdy).set({
    nrRej, marka: s(fd, 'marka').toUpperCase(), model: s(fd, 'model'), rodzaj: s(fd, 'rodzaj'), firma: s(fd, 'firma'), status,
    zadanie: s(fd, 'zadanie'), rokProdukcji: s(fd, 'rok'), vin: s(fd, 'vin').toUpperCase(), paliwo: s(fd, 'paliwo'), dmc: s(fd, 'dmc'), uwagi: s(fd, 'uwagi'),
    etollTyp: TYPY_ETOLL.some((t) => t.kod === s(fd, 'etoll_typ')) ? s(fd, 'etoll_typ') : '', etollNumer: s(fd, 'etoll_numer').slice(0, 60), etollUwagi: s(fd, 'etoll_uwagi').slice(0, 300),
    ...(przebieg !== null && przebieg !== stary?.przebieg ? { przebieg, przebiegData: new Date().toISOString().slice(0, 10) } : {}),
  }).where(eq(pojazdy.id, id));
  odswiez(id);
  return { ok: 'Zapisano dane pojazdu.' };
}

export async function dodajPojazd(fd: FormData) {
  await wymagajBiura();
  const db = await getDb();
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(substring(id from 2)::int), 0)::int` }).from(pojazdy);
  const id = `V${String(max + 1).padStart(3, '0')}`;
  await db.insert(pojazdy).values({ id, nrRej: s(fd, 'nr_rej').toUpperCase(), marka: s(fd, 'marka').toUpperCase(), model: s(fd, 'model'), rodzaj: s(fd, 'rodzaj') || 'CIĘŻAROWY', firma: s(fd, 'firma'), status: 'aktywny' });
  odswiez();
  redirect(`/flota/${id}`);
}

export async function dodajTermin(_: Wynik, fd: FormData): Promise<Wynik> {
  const u = await wymagajBiura();
  const pojazdId = s(fd, 'pojazd');
  const typ = s(fd, 'typ');
  const dataDo = data(s(fd, 'data_do'));
  if (!TYPY_TERMINOW.some((t) => t.kod === typ)) return { blad: 'Wybierz rodzaj terminu.' };
  if (!dataDo) return { blad: 'Podaj datę ważności („do”).' };
  const db = await getDb();
  await db.insert(pojazdyTerminy).values({ pojazdId, typ, dataOd: data(s(fd, 'data_od')), dataDo, numer: s(fd, 'numer'), firma: s(fd, 'firma'), koszt: kwota(s(fd, 'koszt')), uwagi: s(fd, 'uwagi'), utworzyl: u.nazwa });
  await synchronizujPojazd(pojazdId);
  odswiez(pojazdId);
  return { ok: 'Dodano termin.' };
}

export async function usunTermin(fd: FormData) {
  await wymagajBiura();
  const db = await getDb();
  const [t] = await db.delete(pojazdyTerminy).where(eq(pojazdyTerminy.id, Number(s(fd, 'id')))).returning();
  if (t) { await synchronizujPojazd(t.pojazdId); odswiez(t.pojazdId); }
}

export async function dodajNaprawe(_: Wynik, fd: FormData): Promise<Wynik> {
  const u = await wymagajBiura();
  const pojazdId = s(fd, 'pojazd');
  const dataN = data(s(fd, 'data'));
  if (!dataN) return { blad: 'Podaj datę naprawy.' };
  if (!s(fd, 'zakres')) return { blad: 'Opisz zakres naprawy.' };
  const db = await getDb();
  const przebieg = liczba(s(fd, 'przebieg'));
  const [n] = await db.insert(naprawy).values({
    pojazdId, data: dataN, przebieg, warsztat: s(fd, 'warsztat'), kategoria: s(fd, 'kategoria') || 'naprawa', zakres: s(fd, 'zakres'),
    kosztNetto: kwota(s(fd, 'koszt')), nrFaktury: s(fd, 'faktura'), czynnosci: czynnosciZTekstu(fd.getAll('czynnosc').map(String).join(',')).join(','), utworzyl: u.nazwa,
  }).returning();
  const plik = fd.get('plik');
  if (plik instanceof File && plik.size > 0) {
    try { await db.insert(pojazdyPliki).values({ pojazdId, naprawaId: n.id, rodzaj: 'faktura', nazwa: plik.name, plik: await zapiszPlik(plik, { pdf: true }), kto: u.nazwa }); }
    catch (e) { return { blad: `Naprawę zapisano, ale plik nie: ${e instanceof Error ? e.message : ''}` }; }
  }
  // przebieg pojazdu = najwyższy znany odczyt
  if (przebieg !== null) {
    const [p] = await db.select().from(pojazdy).where(eq(pojazdy.id, pojazdId));
    if (!p?.przebieg || przebieg > p.przebieg) await db.update(pojazdy).set({ przebieg, przebiegData: dataN }).where(eq(pojazdy.id, pojazdId));
  }
  // zamknięcie wskazanych usterek
  const ids = fd.getAll('usterka').map(Number).filter(Boolean);
  if (ids.length) await db.update(usterki).set({ status: 'usunieta', naprawaId: n.id, zamknieto: new Date() }).where(and(inArray(usterki.id, ids), eq(usterki.pojazdId, pojazdId)));
  odswiez(pojazdId);
  return { ok: 'Dodano naprawę.' };
}

export async function usunNaprawe(fd: FormData) {
  await wymagajBiura(true);
  const db = await getDb();
  const [n] = await db.delete(naprawy).where(eq(naprawy.id, Number(s(fd, 'id')))).returning();
  if (n) odswiez(n.pojazdId);
}

export async function dodajDokument(_: Wynik, fd: FormData): Promise<Wynik> {
  const u = await wymagajBiura();
  const pojazdId = s(fd, 'pojazd');
  const plik = fd.get('plik');
  if (!(plik instanceof File) || !plik.size) return { blad: 'Wybierz plik.' };
  try {
    const db = await getDb();
    await db.insert(pojazdyPliki).values({ pojazdId, rodzaj: s(fd, 'rodzaj') || 'inne', nazwa: s(fd, 'nazwa') || plik.name, plik: await zapiszPlik(plik, { pdf: true }), kto: u.nazwa });
  } catch (e) { return { blad: e instanceof Error ? e.message : 'Nie udało się zapisać pliku.' }; }
  odswiez(pojazdId);
  return { ok: 'Dodano dokument.' };
}

export async function usunDokument(fd: FormData) {
  await wymagajBiura(true);
  const db = await getDb();
  const [f] = await db.delete(pojazdyPliki).where(eq(pojazdyPliki.id, Number(s(fd, 'id')))).returning();
  if (f) odswiez(f.pojazdId);
}

export async function dodajUsterkeBiuro(fd: FormData) {
  const u = await wymagajBiura();
  const pojazdId = s(fd, 'pojazd');
  if (!s(fd, 'opis')) return;
  await (await getDb()).insert(usterki).values({ pojazdId, opis: s(fd, 'opis'), pilne: fd.get('pilne') === 'tak', zglosil: u.nazwa });
  odswiez(pojazdId);
}

/** Usunięcie usterki (np. wpis pomyłkowy) — tylko administrator; zdjęcia usterki usuwają się razem z nią */
export async function usunUsterke(fd: FormData) {
  await wymagajBiura(true);
  const db = await getDb();
  const [u] = await db.delete(usterki).where(eq(usterki.id, Number(s(fd, 'id')))).returning();
  if (u) odswiez(u.pojazdId);
}

export async function zmienStatusUsterki(fd: FormData) {
  await wymagajBiura();
  const status = s(fd, 'status');
  if (!['nowa', 'w_naprawie', 'usunieta', 'odrzucona'].includes(status)) return;
  const db = await getDb();
  const [u] = await db.update(usterki).set({ status, uwagi: s(fd, 'uwagi') || undefined, zamknieto: OTWARTE_USTERKI.includes(status) ? null : new Date() })
    .where(eq(usterki.id, Number(s(fd, 'id')))).returning();
  if (u) odswiez(u.pojazdId);
}

/** Biuro przekazuje auto do serwisu zewnętrznego (to samo co przyjęcie przez serwis) */
export async function przekazDoSerwisu(_: Wynik, fd: FormData): Promise<Wynik> {
  const u = await wymagajBiura();
  const pojazdId = s(fd, 'pojazd');
  const blad = await przyjmijDoSerwisu({ pojazdId, serwisId: Number(s(fd, 'serwis')), opis: s(fd, 'opis').slice(0, 1000), kto: u.nazwa });
  if (blad) return { blad };
  odswiez(pojazdId); revalidatePath('/serwis');
  return { ok: 'Auto przekazane do serwisu.' };
}

/** Biuro potwierdza odbiór auta z serwisu — auto wraca do pracy */
export async function odbierzZSerwisu(fd: FormData) {
  const u = await wymagajBiura();
  const pojazdId = await potwierdzOdbior(Number(s(fd, 'wizyta')), u.nazwa);
  if (pojazdId) { odswiez(pojazdId); revalidatePath('/serwis'); }
}

/** Plan przeglądów okresowych — interwały i punkt startowy ustawia tylko administrator */
export async function zapiszPrzeglad(_: Wynik, fd: FormData): Promise<Wynik> {
  const u = await wymagajBiura(true);
  const pojazdId = s(fd, 'pojazd'), typ = s(fd, 'typ');
  if (!TYPY_PRZEGLADOW.some((t) => t.kod === typ)) return { blad: 'Nieznany rodzaj przeglądu.' };
  const interwalKm = liczba(s(fd, 'interwal_km')), interwalMies = liczba(s(fd, 'interwal_mies'));
  const bazaData = data(s(fd, 'baza_data')), bazaKm = liczba(s(fd, 'baza_km'));
  if (interwalMies !== null && (interwalMies < 1 || interwalMies > 120)) return { blad: 'Interwał czasu: 1–120 miesięcy.' };
  if (interwalKm !== null && (interwalKm < 500 || interwalKm > 1_000_000)) return { blad: 'Interwał przebiegu: 500–1 000 000 km.' };
  const db = await getDb();
  if (!interwalKm && !interwalMies) {
    await db.delete(pojazdyPrzeglady).where(and(eq(pojazdyPrzeglady.pojazdId, pojazdId), eq(pojazdyPrzeglady.typ, typ)));
    odswiez(pojazdId);
    return { ok: 'Usunięto interwał.' };
  }
  const wartosci = { interwalKm, interwalMies, bazaData, bazaKm, zmienil: u.nazwa, zmieniono: new Date() };
  await db.insert(pojazdyPrzeglady).values({ pojazdId, typ, ...wartosci })
    .onConflictDoUpdate({ target: [pojazdyPrzeglady.pojazdId, pojazdyPrzeglady.typ], set: wartosci });
  odswiez(pojazdId); revalidatePath('/serwis', 'layout');
  return { ok: 'Zapisano.' };
}

/** Ukrycie / odkrycie pojazdu — ukryty widzi tylko administrator (bez rozpiski, serwisu i przypomnień) */
export async function przelaczUkrycie(fd: FormData) {
  await wymagajBiura(true);
  const id = s(fd, 'id');
  const db = await getDb();
  const [p] = await db.select().from(pojazdy).where(eq(pojazdy.id, id));
  if (!p) return;
  if (!p.ukryty && (await otwarteWizyty([id])).length) return; // auto w serwisie — najpierw odbiór
  await db.update(pojazdy).set({ ukryty: !p.ukryty }).where(eq(pojazdy.id, id));
  odswiez(id); revalidatePath('/serwis', 'layout');
}

/** Sprzedaż pojazdu (administrator): status „sprzedany”, dane transakcji; auto znika z floty, rozpiski i serwisu */
export async function sprzedajPojazd(_: Wynik, fd: FormData): Promise<Wynik> {
  const u = await wymagajBiura(true);
  const id = s(fd, 'id');
  const dataS = data(s(fd, 'data_sprzedazy'));
  if (!dataS) return { blad: 'Podaj datę sprzedaży.' };
  const db = await getDb();
  const [p] = await db.select().from(pojazdy).where(eq(pojazdy.id, id));
  if (!p) return { blad: 'Nie ma takiego pojazdu.' };
  if (p.status === 'sprzedany') return { blad: 'Pojazd jest już oznaczony jako sprzedany.' };
  if ((await otwarteWizyty([id])).length) return { blad: 'Auto jest w serwisie zewnętrznym — najpierw potwierdź odbiór.' };
  await db.update(pojazdy).set({ status: 'sprzedany', dataSprzedazy: dataS, nabywca: s(fd, 'nabywca').slice(0, 200), cenaSprzedazy: kwota(s(fd, 'cena')), sprzedazUwagi: s(fd, 'uwagi').slice(0, 500) }).where(eq(pojazdy.id, id));
  // otwarte usterki nie dotyczą już floty
  await db.update(usterki).set({ status: 'odrzucona', zamknieto: new Date(), uwagi: `pojazd sprzedany ${dataS} (${u.nazwa})` })
    .where(and(eq(usterki.pojazdId, id), inArray(usterki.status, OTWARTE_USTERKI)));
  odswiez(id); revalidatePath('/serwis', 'layout');
  return { ok: 'Pojazd oznaczony jako sprzedany.' };
}

export async function cofnijSprzedaz(fd: FormData) {
  await wymagajBiura(true);
  const id = s(fd, 'id');
  await (await getDb()).update(pojazdy).set({ status: 'aktywny', dataSprzedazy: null, nabywca: '', cenaSprzedazy: null, sprzedazUwagi: '' })
    .where(and(eq(pojazdy.id, id), eq(pojazdy.status, 'sprzedany')));
  odswiez(id); revalidatePath('/serwis', 'layout');
}

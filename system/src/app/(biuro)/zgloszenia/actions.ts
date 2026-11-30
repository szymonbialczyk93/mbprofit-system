'use server';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { zgloszenia, pracownicy } from '@/db/schema';
import { wymagajBiura } from '@/lib/auth';
import { dodajZdarzenie, kolejnyNumer, dzisISO } from '@/lib/zgloszenia';
import { zgadnijKategorie, statusInfo, STATUSY } from '@/lib/kategorie';
import { powiadomOZgloszeniu } from '@/lib/push';

/** Powiadomienie push po wysłaniu odpowiedzi (nie spowalnia zapisu w biurze) */
const powiadomPozniej = (id: number) => after(() => powiadomOZgloszeniu(id).catch((e) => console.error('[push]', e)));

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const dataLubNull = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

/** Odbiorca z formularza: nasz kierowca / brygada MPO / inny */
async function odczytajOdbiorce(fd: FormData) {
  const typ = s(fd, 'odbiorca_typ') || 'wewnetrzny';
  if (typ === 'mpo') {
    const kod = s(fd, 'brygada').toUpperCase().replace(/\s+/g, '').replace(/[,;+]/g, '/');
    return { odbiorcaTyp: 'mpo', odbiorcaKod: kod, kierowcaId: null as string | null, opis: kod ? `brygada MPO ${kod}` : '' };
  }
  if (typ === 'inny') {
    const kod = s(fd, 'inny_odbiorca');
    return { odbiorcaTyp: 'inny', odbiorcaKod: kod, kierowcaId: null, opis: kod };
  }
  const kierowcaId = s(fd, 'kierowca_id') || null;
  let opis = '';
  if (kierowcaId) {
    const [p] = await (await getDb()).select().from(pracownicy).where(eq(pracownicy.id, kierowcaId));
    opis = p ? `${p.nazwisko} ${p.imie}`.trim() : kierowcaId;
  }
  return { odbiorcaTyp: 'wewnetrzny', odbiorcaKod: '', kierowcaId, opis };
}

export type StanFormularza = { blad?: string };

export async function zapiszZgloszenie(_: StanFormularza, fd: FormData): Promise<StanFormularza> {
  const u = await wymagajBiura();
  const db = await getDb();
  const id = Number(s(fd, 'id')) || null;
  const ulica = s(fd, 'ulica');
  const opis = s(fd, 'opis');
  if (!ulica) return { blad: 'Podaj adres (ulica / miejscowość).' };
  if (!opis) return { blad: 'Podaj opis zgłoszenia.' };
  const odb = await odczytajOdbiorce(fd);
  if (odb.odbiorcaTyp === 'mpo' && !odb.odbiorcaKod) return { blad: 'Podaj kod brygady MPO (np. 32BR).' };
  const pola = {
    zglaszajacy: s(fd, 'zglaszajacy') || 'MPO', zrodlo: s(fd, 'zrodlo'), rodzaj: s(fd, 'rodzaj'),
    kategoria: s(fd, 'kategoria') || zgadnijKategorie(opis), typDeklaracji: s(fd, 'typ_deklaracji'), sektor: s(fd, 'sektor'),
    ulica, numer: s(fd, 'numer'), miejscowosc: s(fd, 'miejscowosc') || 'Kraków', opis, uwagi: s(fd, 'uwagi'),
    termin: dataLubNull(s(fd, 'termin')), odbiorcaTyp: odb.odbiorcaTyp, odbiorcaKod: odb.odbiorcaKod, kierowcaId: odb.kierowcaId,
  };
  const przypisane = !!(odb.kierowcaId || odb.odbiorcaKod);
  let noweId: number;
  if (id) {
    const [stare] = await db.select().from(zgloszenia).where(eq(zgloszenia.id, id));
    if (!stare) return { blad: 'Zgłoszenie nie istnieje.' };
    const status = stare.status === 'nowe' && przypisane ? 'przekazane' : stare.status;
    await db.update(zgloszenia).set({ ...pola, status, zmieniono: new Date() }).where(eq(zgloszenia.id, id));
    await dodajZdarzenie(id, u.nazwa, 'edycja', 'zmieniono dane zgłoszenia');
    if (stare.kierowcaId !== odb.kierowcaId || stare.odbiorcaKod !== odb.odbiorcaKod) await dodajZdarzenie(id, u.nazwa, 'przypisano', odb.opis || 'usunięto przypisanie');
    if (odb.kierowcaId && stare.kierowcaId !== odb.kierowcaId) powiadomPozniej(id);
    noweId = id;
  } else {
    const rok = new Date().getFullYear();
    let wynik: { id: number }[] = [];
    for (let proba = 0; proba < 3 && !wynik.length; proba++) {
      try {
        wynik = await db.insert(zgloszenia).values({ ...pola, rok, nr: await kolejnyNumer(rok), dyspozytor: u.inicjaly, status: przypisane ? 'przekazane' : 'nowe' }).returning({ id: zgloszenia.id });
      } catch (e) { if (proba === 2) throw e; } // kolizja numeru przy jednoczesnym zapisie — ponów
    }
    noweId = wynik[0].id;
    await dodajZdarzenie(noweId, u.nazwa, 'utworzono');
    if (przypisane) await dodajZdarzenie(noweId, u.nazwa, 'przypisano', odb.opis);
    if (odb.kierowcaId) powiadomPozniej(noweId);
  }
  revalidatePath('/zgloszenia');
  redirect(`/zgloszenia/${noweId}`);
}

export async function przypisz(fd: FormData) {
  const u = await wymagajBiura();
  const db = await getDb();
  const id = Number(s(fd, 'id'));
  const odb = await odczytajOdbiorce(fd);
  const [z] = await db.select().from(zgloszenia).where(eq(zgloszenia.id, id));
  if (!z) return;
  const przypisane = !!(odb.kierowcaId || odb.odbiorcaKod);
  await db.update(zgloszenia).set({
    odbiorcaTyp: odb.odbiorcaTyp, odbiorcaKod: odb.odbiorcaKod, kierowcaId: odb.kierowcaId,
    status: z.status === 'nowe' && przypisane ? 'przekazane' : z.status, zmieniono: new Date(),
  }).where(eq(zgloszenia.id, id));
  await dodajZdarzenie(id, u.nazwa, 'przypisano', odb.opis || 'usunięto przypisanie');
  if (odb.kierowcaId && z.kierowcaId !== odb.kierowcaId) powiadomPozniej(id);
  revalidatePath(`/zgloszenia/${id}`);
}

export async function zmienStatus(fd: FormData) {
  const u = await wymagajBiura();
  const db = await getDb();
  const id = Number(s(fd, 'id'));
  const status = s(fd, 'status');
  if (!STATUSY.some((x) => x.kod === status)) return;
  const powod = status === 'niezrealizowane' ? s(fd, 'powod') : '';
  const dataReal = status === 'zrealizowane' ? dataLubNull(s(fd, 'data_realizacji')) ?? dzisISO() : null;
  const kom = s(fd, 'komentarz');
  await db.update(zgloszenia).set({ status, powod, ...(status === 'zrealizowane' ? { dataRealizacji: dataReal } : {}), zmieniono: new Date() }).where(eq(zgloszenia.id, id));
  await dodajZdarzenie(id, u.nazwa, 'status', [statusInfo(status).nazwa, powod && `powód: ${powod}`, kom].filter(Boolean).join(' — '));
  revalidatePath(`/zgloszenia/${id}`);
}

export async function zapiszOdpowiedz(fd: FormData) {
  const u = await wymagajBiura();
  const db = await getDb();
  const id = Number(s(fd, 'id'));
  const odpowiedz = s(fd, 'odpowiedz');
  const zamknij = fd.get('zamknij') === 'tak';
  await db.update(zgloszenia).set({ odpowiedz, ...(zamknij ? { status: 'zamkniete' } : {}), zmieniono: new Date() }).where(eq(zgloszenia.id, id));
  await dodajZdarzenie(id, u.nazwa, zamknij ? 'status' : 'komentarz', zamknij ? 'Zamknięte — wysłano odpowiedź zwrotną' : 'zapisano odpowiedź zwrotną');
  revalidatePath(`/zgloszenia/${id}`);
}

export async function dodajKomentarz(fd: FormData) {
  const u = await wymagajBiura();
  const id = Number(s(fd, 'id'));
  const tresc = s(fd, 'komentarz');
  if (!tresc) return;
  await dodajZdarzenie(id, u.nazwa, 'komentarz', tresc);
  revalidatePath(`/zgloszenia/${id}`);
}

'use server';
// Akcje panelu serwisu zewnętrznego. Każda sprawdza konto serwisu (wymagajSerwisu) — biuro i kierowcy nie mają tu dostępu.
import { revalidatePath } from 'next/cache';
import { and, eq, gt, inArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { pojazdy, naprawy, usterki, pojazdyPliki, wizytySerwisowe } from '@/db/schema';
import { wymagajSerwisu } from '@/lib/auth';
import { KATEGORIE_NAPRAW, OTWARTE_USTERKI, POZA_FLOTA } from '@/lib/flota';
import { przyjmijDoSerwisu, zmienStanWizyty, OTWARTE_WIZYTY, granicaUsuwaniaWpisu } from '@/lib/serwis';
import { zapiszPlik } from '@/lib/pliki';
import { dzisISO } from '@/lib/zgloszenia';
import { czynnosciZTekstu } from '@/lib/przeglady-stan';

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const kwota = (v: string) => { const n = Number(v.replace(/\s/g, '').replace(',', '.')); return v && Number.isFinite(n) && n >= 0 ? n.toFixed(2) : null; };
const liczba = (v: string) => { const n = parseInt(v.replace(/\D/g, ''), 10); return Number.isFinite(n) ? n : null; };
export type Wynik = { blad?: string; ok?: string };
const MAX_PLIKOW = 5;

const odswiez = (pojazdId: string) => {
  revalidatePath('/serwis'); revalidatePath(`/serwis/${pojazdId}`);
  revalidatePath('/flota', 'layout'); revalidatePath(`/flota/${pojazdId}`); revalidatePath('/rozpiska');
};

export async function przyjmij(_: Wynik, fd: FormData): Promise<Wynik> {
  const u = await wymagajSerwisu();
  const pojazdId = s(fd, 'pojazd');
  const blad = await przyjmijDoSerwisu({ pojazdId, serwisId: u.id, opis: s(fd, 'opis').slice(0, 1000), kto: u.nazwa });
  if (blad) return { blad };
  odswiez(pojazdId);
  return { ok: 'Przyjęto auto do serwisu. Biuro widzi je jako „w serwisie”.' };
}

export async function zmienStan(fd: FormData) {
  const u = await wymagajSerwisu();
  const status = s(fd, 'status') === 'gotowy' ? 'gotowy' : 'w_serwisie';
  const pojazdId = await zmienStanWizyty(Number(s(fd, 'wizyta')), u.id, status);
  if (pojazdId) odswiez(pojazdId);
}

export async function dodajWpis(_: Wynik, fd: FormData): Promise<Wynik> {
  const u = await wymagajSerwisu();
  const pojazdId = s(fd, 'pojazd');
  const data = s(fd, 'data');
  const kategoria = s(fd, 'kategoria');
  const zakres = s(fd, 'zakres');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { blad: 'Podaj datę wykonania prac.' };
  if (data > dzisISO()) return { blad: 'Data nie może być z przyszłości.' };
  if (!KATEGORIE_NAPRAW.some((k) => k.kod === kategoria)) return { blad: 'Wybierz rodzaj prac.' };
  if (!zakres) return { blad: 'Opisz wykonane prace.' };
  const pliki = fd.getAll('pliki').filter((f): f is File => f instanceof File && f.size > 0);
  if (pliki.length > MAX_PLIKOW) return { blad: `Najwyżej ${MAX_PLIKOW} plików naraz.` };
  const db = await getDb();
  const [auto] = await db.select().from(pojazdy).where(eq(pojazdy.id, pojazdId));
  if (!auto || auto.ukryty || POZA_FLOTA.includes(auto.status)) return { blad: 'Nie ma takiego pojazdu.' };
  const przebieg = liczba(s(fd, 'przebieg'));
  const [wizyta] = await db.select().from(wizytySerwisowe)
    .where(and(eq(wizytySerwisowe.pojazdId, pojazdId), eq(wizytySerwisowe.serwisId, u.id), inArray(wizytySerwisowe.status, OTWARTE_WIZYTY)));
  const [n] = await db.insert(naprawy).values({
    pojazdId, data, przebieg, warsztat: u.nazwa, kategoria, zakres: zakres.slice(0, 4000),
    kosztNetto: kwota(s(fd, 'koszt')), nrFaktury: s(fd, 'faktura').slice(0, 60), serwisId: u.id, wizytaId: wizyta?.id ?? null, utworzyl: u.nazwa,
    czynnosci: czynnosciZTekstu(fd.getAll('czynnosc').map(String).join(',')).join(','),
  }).returning();
  const bledyPlikow: string[] = [];
  for (const plik of pliki) {
    try {
      await db.insert(pojazdyPliki).values({ pojazdId, naprawaId: n.id, rodzaj: plik.type === 'application/pdf' ? 'inne' : 'zdjecie', nazwa: plik.name.slice(0, 120), plik: await zapiszPlik(plik, { pdf: true }), kto: u.nazwa });
    } catch (e) { bledyPlikow.push(`${plik.name}: ${e instanceof Error ? e.message : 'błąd'}`); }
  }
  if (przebieg !== null && (!auto.przebieg || przebieg > auto.przebieg)) await db.update(pojazdy).set({ przebieg, przebiegData: data }).where(eq(pojazdy.id, pojazdId));
  const ids = fd.getAll('usterka').map(Number).filter(Boolean);
  if (ids.length) {
    await db.update(usterki).set({ status: 'usunieta', naprawaId: n.id, zamknieto: new Date(), uwagi: `usunięta przez serwis ${u.nazwa}` })
      .where(and(inArray(usterki.id, ids), eq(usterki.pojazdId, pojazdId), inArray(usterki.status, OTWARTE_USTERKI)));
  }
  odswiez(pojazdId);
  return bledyPlikow.length ? { blad: `Wpis zapisano, ale nie wszystkie pliki: ${bledyPlikow.join('; ')}` } : { ok: 'Dodano wpis do historii serwisowej.' };
}

/** Pomyłka: serwis może usunąć własny wpis w ciągu 24 godzin (później — przez biuro) */
export async function usunWpis(fd: FormData) {
  const u = await wymagajSerwisu();
  const db = await getDb();
  const [n] = await db.select().from(naprawy).where(and(eq(naprawy.id, Number(s(fd, 'id'))), eq(naprawy.serwisId, u.id), gt(naprawy.utworzono, granicaUsuwaniaWpisu())));
  if (!n) return;
  // usterki zamknięte tym wpisem wracają do otwartych (przed usunięciem — klucz obcy wyzerowałby powiązanie)
  await db.update(usterki).set({ status: 'nowa', naprawaId: null, zamknieto: null, uwagi: '' }).where(and(eq(usterki.naprawaId, n.id), eq(usterki.status, 'usunieta')));
  await db.delete(naprawy).where(eq(naprawy.id, n.id));
  odswiez(n.pojazdId);
}

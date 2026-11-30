'use server';
import { revalidatePath } from 'next/cache';
import { notInArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { usterki, pojazdy, pojazdyPliki } from '@/db/schema';
import { wymagajKierowcy } from '@/lib/auth';
import { zapiszPlik } from '@/lib/pliki';
import { POZA_FLOTA } from '@/lib/flota';
import { kluczTablicy } from '@/lib/tablice';

export type WynikUsterki = { blad?: string; ok?: string; tablica?: string; opis?: string };

const liczba = (v: FormDataEntryValue | null) => { const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) ? n : null; };

export async function zglosUsterke(_: WynikUsterki, fd: FormData): Promise<WynikUsterki> {
  const k = await wymagajKierowcy();
  const tablica = String(fd.get('tablica') ?? '').trim();
  const opis = String(fd.get('opis') ?? '').trim();
  const echo = { tablica, opis };
  if (kluczTablicy(tablica).length < 4) return { blad: 'Wpisz numer rejestracyjny auta, np. KR 7LF07.', ...echo };
  if (opis.length < 3) return { blad: 'Opisz usterkę.', ...echo };
  const db = await getDb();
  const auta = (await db.select().from(pojazdy).where(notInArray(pojazdy.status, POZA_FLOTA))).filter((a) => !a.ukryty && a.status !== 'prywatny');
  const p = auta.find((a) => a.nrRej && kluczTablicy(a.nrRej) === kluczTablicy(tablica));
  if (!p) return { blad: `Nie znaleziono auta o numerze „${tablica.toUpperCase()}” we flocie. Sprawdź numer albo zadzwoń do biura.`, ...echo };

  // lokalizacja z telefonu (opcjonalna) — tylko sensowne współrzędne
  const lat = liczba(fd.get('lat')), lng = liczba(fd.get('lng')), dok = liczba(fd.get('dokladnosc'));
  const gps = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng, dokladnosc: dok !== null ? Math.round(dok) : null } : {};

  const kto = `${k.imie} ${k.nazwisko}`.trim() || k.pseudonim;
  const [u] = await db.insert(usterki).values({ pojazdId: p.id, opis, pilne: fd.get('pilne') === 'tak', zglosilPracownikId: k.id, zglosil: kto, ...gps }).returning();
  const plik = fd.get('zdjecie');
  let uwaga = '';
  if (plik instanceof File && plik.size > 0) {
    try { await db.insert(pojazdyPliki).values({ pojazdId: p.id, usterkaId: u.id, rodzaj: 'zdjecie', nazwa: `usterka ${u.id}`, plik: await zapiszPlik(plik, { max: 8 * 1024 * 1024 }), kto }); }
    catch (e) { uwaga = ` Zdjęcie nie zostało zapisane (${e instanceof Error ? e.message : 'błąd'}).`; }
  }
  revalidatePath('/flota', 'layout');
  return { ok: `Zgłoszono usterkę ${p.nrRej} (${p.marka} ${p.model}).${'lat' in gps ? ' Dołączono lokalizację.' : ''}${uwaga}` };
}

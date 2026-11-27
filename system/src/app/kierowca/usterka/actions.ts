'use server';
import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { usterki, pojazdy, pojazdyPliki } from '@/db/schema';
import { wymagajKierowcy } from '@/lib/auth';
import { zapiszPlik } from '@/lib/pliki';

export type WynikUsterki = { blad?: string; ok?: string };

export async function zglosUsterke(_: WynikUsterki, fd: FormData): Promise<WynikUsterki> {
  const k = await wymagajKierowcy();
  const pojazdId = String(fd.get('pojazd') ?? '');
  const opis = String(fd.get('opis') ?? '').trim();
  if (!pojazdId) return { blad: 'Wybierz auto.' };
  if (opis.length < 3) return { blad: 'Opisz usterkę.' };
  const db = await getDb();
  const [p] = await db.select().from(pojazdy).where(eq(pojazdy.id, pojazdId));
  if (!p) return { blad: 'Nie znaleziono auta.' };
  const kto = `${k.imie} ${k.nazwisko}`.trim() || k.pseudonim;
  const [u] = await db.insert(usterki).values({ pojazdId, opis, pilne: fd.get('pilne') === 'tak', zglosilPracownikId: k.id, zglosil: kto }).returning();
  const plik = fd.get('zdjecie');
  if (plik instanceof File && plik.size > 0) {
    try { await db.insert(pojazdyPliki).values({ pojazdId, usterkaId: u.id, rodzaj: 'zdjecie', nazwa: `usterka ${u.id}`, plik: await zapiszPlik(plik, { max: 8 * 1024 * 1024 }), kto }); }
    catch (e) { return { ok: `Usterka zgłoszona, ale zdjęcie nie zostało zapisane (${e instanceof Error ? e.message : 'błąd'}).` }; }
  }
  revalidatePath('/flota', 'layout');
  return { ok: `Zgłoszono usterkę ${p.nrRej}. Biuro dostało informację.` };
}

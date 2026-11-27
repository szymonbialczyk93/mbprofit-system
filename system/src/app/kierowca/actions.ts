'use server';
import { revalidatePath } from 'next/cache';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { zgloszenia, zdjecia } from '@/db/schema';
import { wymagajKierowcy } from '@/lib/auth';
import { dodajZdarzenie, dzisISO } from '@/lib/zgloszenia';
import { zapiszZdjecie } from '@/lib/pliki';

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();

/** Zgłoszenie musi należeć do zalogowanego kierowcy */
async function mojeZgloszenie(id: number) {
  const k = await wymagajKierowcy();
  const db = await getDb();
  const [z] = await db.select().from(zgloszenia).where(and(eq(zgloszenia.id, id), eq(zgloszenia.kierowcaId, k.id)));
  if (!z) throw new Error('Brak dostępu do zgłoszenia');
  return { k, z, db, kto: `${k.imie} ${k.nazwisko}`.trim() || k.pseudonim };
}

export async function potwierdzOdbior(fd: FormData) {
  const { z, db, kto } = await mojeZgloszenie(Number(s(fd, 'id')));
  if (z.status !== 'przekazane' && z.status !== 'nowe') return;
  await db.update(zgloszenia).set({ status: 'w_realizacji', zmieniono: new Date() }).where(eq(zgloszenia.id, z.id));
  await dodajZdarzenie(z.id, kto, 'status', 'W realizacji (kierowca przyjął)');
  revalidatePath('/kierowca');
}

export async function oznaczWynik(fd: FormData) {
  const { z, db, kto } = await mojeZgloszenie(Number(s(fd, 'id')));
  const wynik = s(fd, 'wynik');
  const kom = s(fd, 'komentarz');
  if (wynik === 'zrealizowane') {
    await db.update(zgloszenia).set({ status: 'zrealizowane', dataRealizacji: dzisISO(), powod: '', zmieniono: new Date() }).where(eq(zgloszenia.id, z.id));
    await dodajZdarzenie(z.id, kto, 'status', ['Zrealizowane (kierowca)', kom].filter(Boolean).join(' — '));
  } else if (wynik === 'niezrealizowane') {
    const powod = s(fd, 'powod') || 'inne';
    await db.update(zgloszenia).set({ status: 'niezrealizowane', powod, zmieniono: new Date() }).where(eq(zgloszenia.id, z.id));
    await dodajZdarzenie(z.id, kto, 'status', [`Niezrealizowane (kierowca) — powód: ${powod}`, kom].filter(Boolean).join(' — '));
  }
  revalidatePath('/kierowca');
  revalidatePath(`/kierowca/${z.id}`);
}

export async function dodajZdjecieKierowcy(fd: FormData): Promise<{ blad?: string; ok?: boolean }> {
  try {
    const { z, db, kto } = await mojeZgloszenie(Number(s(fd, 'id')));
    const plik = fd.get('zdjecie') as File;
    const nazwa = await zapiszZdjecie(plik);
    await db.insert(zdjecia).values({ zgloszenieId: z.id, plik: nazwa, kto });
    await dodajZdarzenie(z.id, kto, 'zdjecie');
    revalidatePath(`/kierowca/${z.id}`);
    return { ok: true };
  } catch (e) {
    return { blad: e instanceof Error ? e.message : 'Nie udało się zapisać zdjęcia' };
  }
}

export async function komentarzKierowcy(fd: FormData) {
  const { z, kto } = await mojeZgloszenie(Number(s(fd, 'id')));
  const t = s(fd, 'komentarz');
  if (t) await dodajZdarzenie(z.id, kto, 'komentarz', t);
  revalidatePath(`/kierowca/${z.id}`);
}

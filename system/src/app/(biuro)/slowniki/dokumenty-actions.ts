'use server';
// Dokumenty kierowców: nr prawa jazdy i terminy (badania, kwalifikacja, karta kierowcy…)
import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { pracownicy, pracownicyTerminy } from '@/db/schema';
import { wymagajBiura } from '@/lib/auth';
import { TYPY_DOKUMENTOW } from '@/lib/dokumenty-kierowcow';

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
export type Wynik = { blad?: string; ok?: string };
const odswiez = (id: string) => { revalidatePath('/slowniki'); revalidatePath(`/slowniki/pracownik/${id}`); revalidatePath('/rozpiska'); };

export async function zapiszPrawoJazdy(_: Wynik, fd: FormData): Promise<Wynik> {
  await wymagajBiura();
  const id = s(fd, 'id');
  const kategorie = s(fd, 'kategorie').toUpperCase().replace(/\s*[,;]\s*/g, ', ').slice(0, 60);
  await (await getDb()).update(pracownicy).set({ nrPrawaJazdy: s(fd, 'nr_pj').toUpperCase().slice(0, 40), kategoriePj: kategorie }).where(eq(pracownicy.id, id));
  odswiez(id);
  return { ok: 'Zapisano.' };
}

export async function dodajDokumentKierowcy(_: Wynik, fd: FormData): Promise<Wynik> {
  const u = await wymagajBiura();
  const id = s(fd, 'id'), typ = s(fd, 'typ'), dataDo = s(fd, 'data_do');
  if (!TYPY_DOKUMENTOW.some((t) => t.kod === typ)) return { blad: 'Wybierz rodzaj dokumentu.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataDo)) return { blad: 'Podaj datę ważności.' };
  await (await getDb()).insert(pracownicyTerminy).values({ pracownikId: id, typ, dataDo, numer: s(fd, 'numer').slice(0, 60), uwagi: s(fd, 'uwagi').slice(0, 300), utworzyl: u.nazwa });
  odswiez(id);
  return { ok: 'Dodano termin.' };
}

export async function usunDokumentKierowcy(fd: FormData) {
  await wymagajBiura();
  const [t] = await (await getDb()).delete(pracownicyTerminy).where(eq(pracownicyTerminy.id, Number(s(fd, 'id')))).returning();
  if (t) odswiez(t.pracownikId);
}

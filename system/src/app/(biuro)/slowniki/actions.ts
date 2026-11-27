'use server';
import { revalidatePath } from 'next/cache';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { pracownicy, slownik } from '@/db/schema';
import { wymagajBiura } from '@/lib/auth';
import { hashHasla } from '@/lib/hasla';

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();

export async function ustawPin(fd: FormData) {
  await wymagajBiura();
  const id = s(fd, 'id');
  const pin = s(fd, 'pin');
  const db = await getDb();
  if (fd.get('usun') === 'tak') await db.update(pracownicy).set({ pinHash: null }).where(eq(pracownicy.id, id));
  else if (/^\d{4,8}$/.test(pin)) await db.update(pracownicy).set({ pinHash: hashHasla(pin), bledneLogowania: 0, blokadaDo: null }).where(eq(pracownicy.id, id));
  revalidatePath('/slowniki');
}

export async function zapiszPracownika(fd: FormData) {
  await wymagajBiura();
  const db = await getDb();
  await db.update(pracownicy).set({ pseudonim: s(fd, 'pseudonim'), telefon: s(fd, 'telefon'), status: s(fd, 'status') || 'aktywny' }).where(eq(pracownicy.id, s(fd, 'id')));
  revalidatePath('/slowniki');
}

export async function zapiszPozycje(fd: FormData) {
  await wymagajBiura();
  const db = await getDb();
  const typ = s(fd, 'typ'), kod = s(fd, 'kod'), nazwa = s(fd, 'nazwa');
  if (!typ || !kod) return;
  await db.insert(slownik).values({ typ, kod, nazwa, kolejnosc: 999 }).onConflictDoUpdate({ target: [slownik.typ, slownik.kod], set: { nazwa, aktywny: fd.get('aktywny') !== 'nie' } });
  revalidatePath('/slowniki');
}

export async function usunPozycje(fd: FormData) {
  await wymagajBiura();
  const db = await getDb();
  await db.update(slownik).set({ aktywny: false }).where(and(eq(slownik.typ, s(fd, 'typ')), eq(slownik.kod, s(fd, 'kod'))));
  revalidatePath('/slowniki');
}

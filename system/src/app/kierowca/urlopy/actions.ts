'use server';
import { revalidatePath } from 'next/cache';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { nieobecnosci } from '@/db/schema';
import { wymagajKierowcy } from '@/lib/auth';
import { sprawdzNieobecnosc } from '@/lib/urlopy';
import { dniTekst } from '@/lib/dni-robocze';

export type WynikWniosku = { blad?: string; ostrzezenia?: string[]; ok?: string; dane?: Record<string, string> };
const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const DOZWOLONE = ['U', 'UZ', 'O', 'UB', 'L4'];

export async function zlozWniosek(_: WynikWniosku, fd: FormData): Promise<WynikWniosku> {
  const k = await wymagajKierowcy();
  const p = { pracownikId: k.id, typ: s(fd, 'typ'), od: s(fd, 'od'), do: s(fd, 'do') || s(fd, 'od') };
  const dane = { typ: p.typ, od: p.od, do: p.do, uwagi: s(fd, 'uwagi') };
  if (!DOZWOLONE.includes(p.typ)) return { blad: 'Wybierz rodzaj.', dane };
  const spr = await sprawdzNieobecnosc(p);
  if (spr.bledy.length) return { blad: spr.bledy.join(' '), dane };
  if (spr.ostrzezenia.length && fd.get('mimo') !== 'tak') return { ostrzezenia: spr.ostrzezenia, dane };
  const db = await getDb();
  await db.insert(nieobecnosci).values({ ...p, dni: spr.dni, uwagi: dane.uwagi, status: 'wniosek', zrodlo: 'kierowca', utworzyl: `${k.imie} ${k.nazwisko}`.trim() });
  revalidatePath('/kierowca/urlopy');
  revalidatePath('/urlopy', 'layout');
  return { ok: `Wniosek wysłany do biura (${dniTekst(spr.dni)}).` };
}

export async function anulujWniosek(fd: FormData) {
  const k = await wymagajKierowcy();
  const db = await getDb();
  await db.update(nieobecnosci).set({ status: 'anulowany' })
    .where(and(eq(nieobecnosci.id, Number(s(fd, 'id'))), eq(nieobecnosci.pracownikId, k.id), eq(nieobecnosci.status, 'wniosek')));
  revalidatePath('/kierowca/urlopy');
  revalidatePath('/urlopy', 'layout');
}

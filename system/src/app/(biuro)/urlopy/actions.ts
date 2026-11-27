'use server';
import { revalidatePath } from 'next/cache';
import { and, eq, isNull, inArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { nieobecnosci, limityUrlopow, pracownicy } from '@/db/schema';
import { wymagajBiura } from '@/lib/auth';
import { sprawdzNieobecnosc, TYPY_NIEOBECNOSCI } from '@/lib/urlopy';
import { dniTekst } from '@/lib/dni-robocze';

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
export type WynikUrlopu = { blad?: string; ostrzezenia?: string[]; ok?: string; dane?: Record<string, string> };
const echo = (fd: FormData) => Object.fromEntries(['pracownik', 'typ', 'od', 'do', 'uwagi', 'zatwierdz'].map((k) => [k, s(fd, k)]));

const odswiez = () => { revalidatePath('/urlopy', 'layout'); revalidatePath('/kierowca', 'layout'); };

export async function dodajNieobecnosc(_: WynikUrlopu, fd: FormData): Promise<WynikUrlopu> {
  const u = await wymagajBiura();
  const p = { pracownikId: s(fd, 'pracownik'), typ: s(fd, 'typ'), od: s(fd, 'od'), do: s(fd, 'do') || s(fd, 'od') };
  if (!p.pracownikId) return { blad: 'Wybierz pracownika.', dane: echo(fd) };
  if (!TYPY_NIEOBECNOSCI.some((t) => t.kod === p.typ)) return { blad: 'Wybierz rodzaj nieobecności.', dane: echo(fd) };
  const spr = await sprawdzNieobecnosc(p);
  if (spr.bledy.length) return { blad: spr.bledy.join(' '), dane: echo(fd) };
  if (spr.ostrzezenia.length && fd.get('mimo') !== 'tak') return { ostrzezenia: spr.ostrzezenia, dane: echo(fd) };
  const zatwierdz = fd.get('zatwierdz') === 'tak';
  const db = await getDb();
  await db.insert(nieobecnosci).values({
    ...p, dni: spr.dni, uwagi: s(fd, 'uwagi'), zrodlo: 'biuro', utworzyl: u.nazwa,
    status: zatwierdz ? 'zatwierdzony' : 'wniosek', ...(zatwierdz ? { zdecydowal: u.nazwa, zdecydowano: new Date() } : {}),
  });
  odswiez();
  return { ok: `Zapisano (${dniTekst(spr.dni)})${zatwierdz ? ' i zatwierdzono' : ' jako wniosek'}.` };
}

export async function decyzja(fd: FormData) {
  const u = await wymagajBiura();
  const id = Number(s(fd, 'id'));
  const status = s(fd, 'decyzja');
  if (!['zatwierdzony', 'odrzucony', 'anulowany'].includes(status)) return;
  const db = await getDb();
  await db.update(nieobecnosci).set({ status, zdecydowal: u.nazwa, zdecydowano: new Date(), ...(s(fd, 'uwagi') ? { uwagi: s(fd, 'uwagi') } : {}) }).where(eq(nieobecnosci.id, id));
  odswiez();
}

export async function zapiszLimit(fd: FormData) {
  await wymagajBiura();
  const db = await getDb();
  const v = { przysluguje: Math.max(0, Number(s(fd, 'przysluguje')) || 0), zalegle: Math.max(0, Number(s(fd, 'zalegle')) || 0) };
  await db.insert(limityUrlopow).values({ pracownikId: s(fd, 'pracownik'), rok: Number(s(fd, 'rok')), ...v })
    .onConflictDoUpdate({ target: [limityUrlopow.pracownikId, limityUrlopow.rok], set: v });
  odswiez();
}

/** Ustawia ten sam wymiar wszystkim aktywnym pracownikom UOP, którzy nie mają jeszcze limitu na dany rok */
export async function ustawDomyslnyLimit(fd: FormData) {
  await wymagajBiura(true);
  const rok = Number(s(fd, 'rok'));
  const dni = Number(s(fd, 'dni'));
  if (!rok || ![20, 26].includes(dni)) return;
  const db = await getDb();
  const bez = await db.select({ id: pracownicy.id }).from(pracownicy)
    .leftJoin(limityUrlopow, and(eq(limityUrlopow.pracownikId, pracownicy.id), eq(limityUrlopow.rok, rok)))
    .where(and(eq(pracownicy.status, 'aktywny'), eq(pracownicy.umowa, 'UOP'), isNull(limityUrlopow.rok)));
  if (bez.length) await db.insert(limityUrlopow).values(bez.map((p) => ({ pracownikId: p.id, rok, przysluguje: dni, zalegle: 0 })));
  odswiez();
}

export async function zatwierdzWszystkie(fd: FormData) {
  const u = await wymagajBiura(true);
  const ids = fd.getAll('id').map(Number).filter(Boolean);
  if (!ids.length) return;
  const db = await getDb();
  await db.update(nieobecnosci).set({ status: 'zatwierdzony', zdecydowal: u.nazwa, zdecydowano: new Date() }).where(and(inArray(nieobecnosci.id, ids), eq(nieobecnosci.status, 'wniosek')));
  odswiez();
}

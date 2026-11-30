'use server';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { uzytkownicy, pracownicy } from '@/db/schema';
import { sprawdzHaslo } from '@/lib/hasla';
import { utworzSesje, usunSesje, MAX_PROB, BLOKADA_MIN } from '@/lib/auth';
import { statusPozwalaNaLogowanie } from '@/lib/pracownicy';

export type StanLogowania = { blad?: string };

export async function zalogujBiuro(_: StanLogowania, fd: FormData): Promise<StanLogowania> {
  const login = String(fd.get('login') ?? '').trim().toLowerCase();
  const haslo = String(fd.get('haslo') ?? '');
  const db = await getDb();
  const [u] = await db.select().from(uzytkownicy).where(eq(uzytkownicy.login, login));
  if (u?.blokadaDo && u.blokadaDo > new Date()) return { blad: `Konto zablokowane po ${MAX_PROB} błędnych próbach. Spróbuj za ${BLOKADA_MIN} min.` };
  if (!u || !u.aktywny || !sprawdzHaslo(haslo, u.hasloHash)) {
    if (u) {
      const proby = u.bledneLogowania + 1;
      await db.update(uzytkownicy).set({ bledneLogowania: proby >= MAX_PROB ? 0 : proby, blokadaDo: proby >= MAX_PROB ? new Date(Date.now() + BLOKADA_MIN * 6e4) : null }).where(eq(uzytkownicy.id, u.id));
    }
    return { blad: 'Nieprawidłowy login lub hasło.' };
  }
  await db.update(uzytkownicy).set({ bledneLogowania: 0, blokadaDo: null }).where(eq(uzytkownicy.id, u.id));
  await utworzSesje('biuro', u.id);
  redirect(u.rola === 'serwis' ? '/serwis' : '/zgloszenia');
}

export async function wylogujBiuro() {
  await usunSesje('biuro'); // to samo ciasteczko dla biura i serwisu
  redirect('/logowanie');
}

export async function zalogujKierowce(_: StanLogowania, fd: FormData): Promise<StanLogowania> {
  const id = String(fd.get('pracownik') ?? '');
  const pin = String(fd.get('pin') ?? '').trim();
  const db = await getDb();
  const [p] = await db.select().from(pracownicy).where(eq(pracownicy.id, id));
  if (!p || !statusPozwalaNaLogowanie(p.status)) return { blad: 'Nieprawidłowy PIN.' };
  if (p?.blokadaDo && p.blokadaDo > new Date()) return { blad: `Zbyt wiele błędnych prób. Spróbuj za ${BLOKADA_MIN} min albo zadzwoń do biura.` };
  if (!p.pinHash || !sprawdzHaslo(pin, p.pinHash)) {
    const proby = p.bledneLogowania + 1;
    await db.update(pracownicy).set({ bledneLogowania: proby >= MAX_PROB ? 0 : proby, blokadaDo: proby >= MAX_PROB ? new Date(Date.now() + BLOKADA_MIN * 6e4) : null }).where(eq(pracownicy.id, p.id));
    return { blad: 'Nieprawidłowy PIN.' };
  }
  await db.update(pracownicy).set({ bledneLogowania: 0, blokadaDo: null }).where(eq(pracownicy.id, p.id));
  await utworzSesje('kierowca', p.id);
  redirect('/kierowca');
}

export async function wylogujKierowce() {
  await usunSesje('kierowca');
  redirect('/kierowca/logowanie');
}

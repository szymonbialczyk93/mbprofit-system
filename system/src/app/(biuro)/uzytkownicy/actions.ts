'use server';
import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { uzytkownicy } from '@/db/schema';
import { wymagajBiura, wymagajKonta } from '@/lib/auth';
import { hashHasla, sprawdzHaslo } from '@/lib/hasla';

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
export type Wynik = { blad?: string; ok?: string };

export async function dodajUzytkownika(_: Wynik, fd: FormData): Promise<Wynik> {
  await wymagajBiura(true);
  const login = s(fd, 'login').toLowerCase(), nazwa = s(fd, 'nazwa'), haslo = String(fd.get('haslo') ?? '');
  if (!/^[a-z0-9._-]{3,30}$/.test(login)) return { blad: 'Login: 3–30 znaków (litery, cyfry, kropka, myślnik).' };
  if (!nazwa) return { blad: s(fd, 'rola') === 'serwis' ? 'Podaj nazwę firmy serwisowej.' : 'Podaj imię i nazwisko.' };
  if (haslo.length < 10) return { blad: 'Hasło musi mieć co najmniej 10 znaków.' };
  const db = await getDb();
  const [jest] = await db.select().from(uzytkownicy).where(eq(uzytkownicy.login, login));
  if (jest) return { blad: 'Taki login już istnieje.' };
  await db.insert(uzytkownicy).values({ login, nazwa, inicjaly: s(fd, 'inicjaly').toUpperCase(), rola: ['admin', 'serwis'].includes(s(fd, 'rola')) ? s(fd, 'rola') : 'dyspozytor', hasloHash: hashHasla(haslo) });
  revalidatePath('/uzytkownicy');
  return { ok: `Dodano konto „${login}”. Przekaż hasło osobiście.` };
}

export async function przelaczAktywnosc(fd: FormData) {
  const ja = await wymagajBiura(true);
  const id = Number(s(fd, 'id'));
  if (id === ja.id) return;
  const db = await getDb();
  const [u] = await db.select().from(uzytkownicy).where(eq(uzytkownicy.id, id));
  if (u) await db.update(uzytkownicy).set({ aktywny: !u.aktywny }).where(eq(uzytkownicy.id, id));
  revalidatePath('/uzytkownicy');
}

export async function resetujHaslo(_: Wynik, fd: FormData): Promise<Wynik> {
  await wymagajBiura(true);
  const haslo = String(fd.get('haslo') ?? '');
  if (haslo.length < 10) return { blad: 'Hasło musi mieć co najmniej 10 znaków.' };
  const db = await getDb();
  await db.update(uzytkownicy).set({ hasloHash: hashHasla(haslo), bledneLogowania: 0, blokadaDo: null }).where(eq(uzytkownicy.id, Number(s(fd, 'id'))));
  return { ok: 'Hasło zmienione.' };
}

export async function zmienMojeHaslo(_: Wynik, fd: FormData): Promise<Wynik> {
  const ja = await wymagajKonta(); // także konto serwisu
  const stare = String(fd.get('stare') ?? ''), nowe = String(fd.get('nowe') ?? ''), nowe2 = String(fd.get('nowe2') ?? '');
  const db = await getDb();
  const [u] = await db.select().from(uzytkownicy).where(eq(uzytkownicy.id, ja.id));
  if (!u || !sprawdzHaslo(stare, u.hasloHash)) return { blad: 'Obecne hasło jest nieprawidłowe.' };
  if (nowe.length < 10) return { blad: 'Nowe hasło musi mieć co najmniej 10 znaków.' };
  if (nowe !== nowe2) return { blad: 'Nowe hasła nie są takie same.' };
  await db.update(uzytkownicy).set({ hasloHash: hashHasla(nowe) }).where(eq(uzytkownicy.id, ja.id));
  return { ok: 'Hasło zmienione. Jeśli to było hasło startowe, usuń linie ADMIN_… z pliku .env.local.' };
}

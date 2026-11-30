import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { and, eq, gt } from 'drizzle-orm';
import { getDb } from '@/db';
import { sesje, uzytkownicy, pracownicy } from '@/db/schema';
import { losowyToken, sha256 } from './hasla';
import { statusPozwalaNaLogowanie } from './pracownicy';

export const COOKIE_BIURO = 'mbp_biuro';
export const COOKIE_KIEROWCA = 'mbp_kierowca';
const DNI_BIURO = 7;
/** Sesja kierowcy wygasa po tylu dniach BEZ używania aplikacji — każde wejście przedłuża ją od nowa */
export const DNI_KIEROWCA = 30;
// ciasteczko kierowcy żyje dłużej niż sesja; o wylogowaniu decyduje data `wygasa` w bazie (przesuwana przy użyciu)
const DNI_CIASTECZKA_KIEROWCY = 365;

export async function utworzSesje(typ: 'biuro' | 'kierowca', id: number | string) {
  const db = await getDb();
  const token = losowyToken();
  const dni = typ === 'biuro' ? DNI_BIURO : DNI_KIEROWCA;
  const wygasa = new Date(Date.now() + dni * 864e5);
  await db.insert(sesje).values({
    tokenHash: sha256(token), typ, wygasa,
    uzytkownikId: typ === 'biuro' ? Number(id) : null,
    pracownikId: typ === 'kierowca' ? String(id) : null,
  });
  (await cookies()).set(typ === 'biuro' ? COOKIE_BIURO : COOKIE_KIEROWCA, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/',
    expires: typ === 'biuro' ? wygasa : new Date(Date.now() + DNI_CIASTECZKA_KIEROWCY * 864e5),
  });
}

export async function usunSesje(typ: 'biuro' | 'kierowca') {
  const jar = await cookies();
  const name = typ === 'biuro' ? COOKIE_BIURO : COOKIE_KIEROWCA;
  const token = jar.get(name)?.value;
  if (token) await (await getDb()).delete(sesje).where(eq(sesje.tokenHash, sha256(token)));
  jar.delete(name);
}

async function sesjaZCookie(name: string) {
  const token = (await cookies()).get(name)?.value;
  if (!token) return null;
  const db = await getDb();
  const [s] = await db.select().from(sesje).where(and(eq(sesje.tokenHash, sha256(token)), gt(sesje.wygasa, new Date())));
  return s ?? null;
}

export type UzytkownikBiura = { id: number; login: string; nazwa: string; inicjaly: string; rola: string };

export async function pobierzUzytkownika(): Promise<UzytkownikBiura | null> {
  const s = await sesjaZCookie(COOKIE_BIURO);
  if (!s?.uzytkownikId) return null;
  const db = await getDb();
  const [u] = await db.select().from(uzytkownicy).where(and(eq(uzytkownicy.id, s.uzytkownikId), eq(uzytkownicy.aktywny, true)));
  return u ? { id: u.id, login: u.login, nazwa: u.nazwa, inicjaly: u.inicjaly, rola: u.rola } : null;
}

/** Wymaga zalogowanego użytkownika biura (opcjonalnie admina) — inaczej przekierowanie do logowania */
export async function wymagajBiura(admin = false): Promise<UzytkownikBiura> {
  const u = await pobierzUzytkownika();
  if (!u) redirect('/logowanie');
  if (admin && u.rola !== 'admin') redirect('/zgloszenia');
  return u;
}

export async function pobierzKierowce() {
  const s = await sesjaZCookie(COOKIE_KIEROWCA);
  if (!s?.pracownikId) return null;
  const db = await getDb();
  const [p] = await db.select().from(pracownicy).where(eq(pracownicy.id, s.pracownikId));
  if (!p || !p.pinHash || !statusPozwalaNaLogowanie(p.status)) return null;
  // przedłużenie sesji o 30 dni od teraz (najwyżej raz na dobę, żeby nie zapisywać przy każdym odświeżeniu)
  const nowa = Date.now() + DNI_KIEROWCA * 864e5;
  if (nowa - s.wygasa.getTime() > 864e5) {
    await db.update(sesje).set({ wygasa: new Date(nowa) }).where(eq(sesje.tokenHash, s.tokenHash));
  }
  return p;
}

/** Identyfikator (hash) bieżącej sesji kierowcy — subskrypcja push jest przypięta do sesji */
export async function hashSesjiKierowcy(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE_KIEROWCA)?.value;
  return token ? sha256(token) : null;
}

export async function wymagajKierowcy() {
  const p = await pobierzKierowce();
  if (!p) redirect('/kierowca/logowanie');
  return p;
}

/** Blokada po 5 błędnych próbach na 15 minut */
export const MAX_PROB = 5;
export const BLOKADA_MIN = 15;

// Hashowanie haseł i PIN-ów (scrypt z node:crypto — bez dodatkowych bibliotek)
import { scryptSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';

export function hashHasla(haslo: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(haslo, salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function sprawdzHaslo(haslo: string, zapis: string | null | undefined): boolean {
  if (!zapis) return false;
  const [alg, s, h] = zapis.split('$');
  if (alg !== 'scrypt' || !s || !h) return false;
  const expected = Buffer.from(h, 'base64');
  const actual = scryptSync(haslo, Buffer.from(s, 'base64'), expected.length);
  return timingSafeEqual(expected, actual);
}

export const losowyToken = () => randomBytes(32).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/** Losowe hasło startowe (bez mylących znaków) */
export function losoweHaslo(dl = 14): string {
  const zn = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(randomBytes(dl), (b) => zn[b % zn.length]).join('');
}

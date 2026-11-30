'use server';
// Włączanie i wyłączanie powiadomień push na telefonie kierowcy
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { pushSubskrypcje } from '@/db/schema';
import { wymagajKierowcy, hashSesjiKierowcy } from '@/lib/auth';
import { powiadomKierowce } from '@/lib/push';

type Subskrypcja = { endpoint?: string; keys?: { p256dh?: string; auth?: string } };

export async function zapiszSubskrypcje(sub: Subskrypcja, urzadzenie: string): Promise<{ ok: boolean; blad?: string }> {
  const k = await wymagajKierowcy();
  const sesja = await hashSesjiKierowcy();
  const endpoint = String(sub?.endpoint ?? ''), p256dh = String(sub?.keys?.p256dh ?? ''), auth = String(sub?.keys?.auth ?? '');
  if (!sesja || !/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) {
    return { ok: false, blad: 'Nieprawidłowe dane powiadomień.' };
  }
  const db = await getDb();
  const wartosci = { p256dh, auth, pracownikId: k.id, sesjaHash: sesja, urzadzenie: urzadzenie.slice(0, 60) };
  // ten sam telefon (endpoint) po ponownym zalogowaniu — przepisany na bieżącą sesję i kierowcę
  await db.insert(pushSubskrypcje).values({ endpoint, ...wartosci, utworzono: new Date() }).onConflictDoUpdate({ target: pushSubskrypcje.endpoint, set: wartosci });
  return { ok: true };
}

export async function usunSubskrypcje(endpoint: string) {
  const k = await wymagajKierowcy();
  const db = await getDb();
  const [s] = await db.select().from(pushSubskrypcje).where(eq(pushSubskrypcje.endpoint, String(endpoint)));
  if (s && s.pracownikId === k.id) await db.delete(pushSubskrypcje).where(eq(pushSubskrypcje.id, s.id));
}

export async function wyslijTestowe(): Promise<{ ok: boolean; blad?: string }> {
  const k = await wymagajKierowcy();
  const ile = await powiadomKierowce(k.id, { tytul: 'MBPROFIT: powiadomienia działają', tresc: 'Tak będą wyglądać powiadomienia o nowych zgłoszeniach.', url: '/kierowca', tag: 'test' });
  return ile ? { ok: true } : { ok: false, blad: 'Nie udało się wysłać. Wyłącz i włącz powiadomienia ponownie.' };
}

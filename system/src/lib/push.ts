import 'server-only';
// Powiadomienia push (Web Push, standard VAPID) — bez zewnętrznego dostawcy i bez opłat.
// Klucze: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY w .env.production.local (tworzy je wdrozenie\instaluj.ps1).
// Lokalnie, bez kluczy w env, para jest generowana raz i zapisywana w .data/vapid.json.
import path from 'node:path';
import * as fs from 'node:fs';
import { and, eq, gt, inArray } from 'drizzle-orm';
import { generateVAPIDKeys, sendNotification } from 'web-push';
import { getDb } from '@/db';
import { pushSubskrypcje, sesje, zgloszenia } from '@/db/schema';
import { nrZgloszenia, OTWARTE } from './kategorie';
import { pobierzSlowniki, nazwaZ } from './slowniki';

type Klucze = { publicKey: string; privateKey: string };
const g = globalThis as unknown as { __vapid?: Klucze | null };

export function kluczePush(): Klucze | null {
  if (g.__vapid !== undefined) return g.__vapid;
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
  if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) return (g.__vapid = { publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY });
  if (process.env.NODE_ENV === 'production') {
    console.warn('[push] brak VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY — powiadomienia wyłączone');
    return (g.__vapid = null);
  }
  const plik = path.resolve(/*turbopackIgnore: true*/ process.cwd(), '.data', 'vapid.json');
  try {
    return (g.__vapid = JSON.parse(fs.readFileSync(plik, 'utf8')) as Klucze);
  } catch {
    const k = generateVAPIDKeys();
    fs.mkdirSync(path.dirname(plik), { recursive: true });
    fs.writeFileSync(plik, JSON.stringify(k));
    return (g.__vapid = k);
  }
}

/** Adres wymagany przez standard VAPID (kontakt do nadawcy) */
const nadawca = () => {
  const url = process.env.APP_URL ?? '';
  return url.startsWith('https://') ? url : 'https://mbprofit.pl';
};

export type Powiadomienie = { tytul: string; tresc: string; url: string; tag?: string };

/** Wysyła powiadomienie na wszystkie telefony kierowcy z aktywną sesją. Zwraca liczbę dostarczonych do usługi push. */
export async function powiadomKierowce(pracownikId: string, p: Powiadomienie): Promise<number> {
  const k = kluczePush();
  if (!k) return 0;
  const db = await getDb();
  const lista = await db.select({ id: pushSubskrypcje.id, endpoint: pushSubskrypcje.endpoint, p256dh: pushSubskrypcje.p256dh, auth: pushSubskrypcje.auth, utworzono: pushSubskrypcje.utworzono })
    .from(pushSubskrypcje).innerJoin(sesje, eq(sesje.tokenHash, pushSubskrypcje.sesjaHash))
    .where(and(eq(pushSubskrypcje.pracownikId, pracownikId), gt(sesje.wygasa, new Date())));
  const tresc = JSON.stringify(p);
  let ok = 0;
  const wygasle: number[] = [];
  await Promise.all(lista.map(async (s) => {
    try {
      await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, tresc, {
        vapidDetails: { subject: nadawca(), publicKey: k.publicKey, privateKey: k.privateKey },
        TTL: 12 * 3600, // telefon wyłączony dłużej niż 12 h — powiadomienie przepada (lista w aplikacji i tak je pokaże)
        urgency: 'high',
        timeout: 15000,
      });
      ok++;
      await db.update(pushSubskrypcje).set({ ostatnioWyslano: new Date() }).where(eq(pushSubskrypcje.id, s.id));
    } catch (e) {
      const kod = (e as { statusCode?: number }).statusCode;
      // 410: telefon wycofał zgodę lub odinstalował aplikację. 404 bywa chwilowe tuż po włączeniu
      // powiadomień, więc usuwamy dopiero subskrypcję starszą niż godzina (telefon i tak ponawia zapis przy otwarciu aplikacji).
      const stara = Date.now() - s.utworzono.getTime() > 3600e3;
      if (kod === 410 || (kod === 404 && stara)) wygasle.push(s.id);
      console.error(`[push] błąd wysyłki (${kod ?? '?'})${wygasle.includes(s.id) ? ' — subskrypcja usunięta' : ''}:`, e instanceof Error ? e.message : e);
    }
  }));
  if (wygasle.length) await db.delete(pushSubskrypcje).where(inArray(pushSubskrypcje.id, wygasle));
  return ok;
}

/** Treść powiadomienia o zgłoszeniu: adres w tytule, kategoria, opis i termin w treści */
export async function trescOZgloszeniu(z: typeof zgloszenia.$inferSelect): Promise<Powiadomienie> {
  const slowniki = await pobierzSlowniki();
  const kategoria = z.kategoria ? nazwaZ(slowniki.kategoria, z.kategoria) : '';
  const opis = z.opis.length > 90 ? `${z.opis.slice(0, 89)}…` : z.opis;
  return {
    tytul: `Nowe zgłoszenie: ${`${z.ulica} ${z.numer}`.trim()}`,
    tresc: [kategoria, opis, z.termin ? `termin ${z.termin.split('-').reverse().join('.')}` : ''].filter(Boolean).join(' · '),
    url: `/kierowca/${z.id}`,
    tag: `zgloszenie-${nrZgloszenia(z)}`,
  };
}

/** Powiadomienie kierowcy o przypisanym zgłoszeniu (nowym lub przepisanym na niego) */
export async function powiadomOZgloszeniu(zgloszenieId: number) {
  const db = await getDb();
  const [z] = await db.select().from(zgloszenia).where(eq(zgloszenia.id, zgloszenieId));
  if (!z?.kierowcaId || !(OTWARTE as string[]).includes(z.status)) return;
  await powiadomKierowce(z.kierowcaId, await trescOZgloszeniu(z));
}

/** Czy kierowcy mają włączone powiadomienia (aktywna sesja + subskrypcja) — do podglądu w biurze */
export async function kierowcyZPowiadomieniami(): Promise<Set<string>> {
  const db = await getDb();
  const r = await db.selectDistinct({ id: pushSubskrypcje.pracownikId }).from(pushSubskrypcje)
    .innerJoin(sesje, eq(sesje.tokenHash, pushSubskrypcje.sesjaHash)).where(gt(sesje.wygasa, new Date()));
  return new Set(r.map((x) => x.id));
}

import { timingSafeEqual } from 'node:crypto';
import { inArray, desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { usterki, pojazdy } from '@/db/schema';
import { terminyDoPrzypomnienia, nazwaTerminu, OTWARTE_USTERKI } from '@/lib/flota';
import { wyslijMail } from '@/lib/poczta';
import { dokumentyDoPrzypomnienia } from '@/lib/dokumenty';
import { nazwaDokumentu } from '@/lib/dokumenty-kierowcow';
import { przegladyPojazdow } from '@/lib/przeglady';
import { nazwaPrzegladu } from '@/lib/przeglady-stan';
import { pracownicy } from '@/db/schema';
import { statusPozwalaNaLogowanie } from '@/lib/pracownicy';

/**
 * Codzienne przypomnienie e-mail o terminach floty (uruchamiane z crona na serwerze, np. 6:00):
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://system.mbprofit.pl/api/cron/przypomnienia
 * Przypomina o terminach przeterminowanych oraz takich, do których zostało dokładnie 30, 14, 7, 3 lub 1 dzień,
 * a także o otwartych pilnych usterkach. Adresaci: FLOTA_EMAIL (kilka po przecinku).
 */
export async function GET(req: Request) {
  const sekret = process.env.CRON_SECRET ?? '';
  const podany = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const ok = sekret.length >= 16 && podany.length === sekret.length && timingSafeEqual(Buffer.from(podany), Buffer.from(sekret));
  if (!ok) return new Response('Brak dostępu', { status: 401 });

  const terminy = await terminyDoPrzypomnienia(30);
  const wazne = terminy.filter((t) => t.stan.kod === 'po' || [30, 14, 7, 3, 1, 0].includes(t.stan.dni ?? -1));
  const db = await getDb();
  const pilne = await db.select({ u: usterki, nrRej: pojazdy.nrRej, ukryty: pojazdy.ukryty, status: pojazdy.status }).from(usterki).innerJoin(pojazdy, eq(pojazdy.id, usterki.pojazdId))
    .where(inArray(usterki.status, OTWARTE_USTERKI)).orderBy(desc(usterki.utworzono));
  const pilneOtwarte = pilne.filter((x) => x.u.pilne && !x.ukryty && x.status !== 'prywatny' && !['sprzedany', 'wycofany'].includes(x.status));

  // dokumenty kierowców: te same progi co terminy floty
  const [dokumenty, ludzie, plan, auta] = await Promise.all([
    dokumentyDoPrzypomnienia(30), db.select().from(pracownicy), przegladyPojazdow(undefined, { tylkoFlota: true, zUkrytymi: false }), db.select().from(pojazdy),
  ]);
  const osoba = new Map(ludzie.map((p) => [p.id, p]));
  const dok = dokumenty.filter((d) => statusPozwalaNaLogowanie(osoba.get(d.pracownikId)?.status ?? '') && (d.stan.kod === 'po' || [30, 14, 7, 3, 1, 0].includes(d.stan.dni ?? -1)));
  // przeglądy: po terminie codziennie, zbliżające się — w poniedziałki
  const poniedzialek = new Date().getDay() === 1;
  const auto = new Map(auta.map((a) => [a.id, a]));
  const przeglady = [...plan.entries()].flatMap(([id, l]) => l.map((x) => ({ ...x, auto: auto.get(id) })))
    .filter((x) => x.auto && !['sprzedany', 'wycofany'].includes(x.auto.status) && (x.stan?.kod === 'po' || (poniedzialek && x.stan?.kod === 'wkrotce')));

  const linie = [
    ...(wazne.length ? ['TERMINY FLOTY:', ...wazne.map((t) => `- ${t.pojazd.nrRej} (${t.pojazd.marka} ${t.pojazd.model}): ${nazwaTerminu(t.typ)} do ${t.data_do} — ${t.stan.tekst}`), ''] : []),
    ...(pilneOtwarte.length ? ['PILNE USTERKI:', ...pilneOtwarte.map((x) => `- ${x.nrRej}: ${x.u.opis} (${x.u.zglosil})`), ''] : []),
    ...(przeglady.length ? ['PRZEGLĄDY OKRESOWE:', ...przeglady.map((x) => `- ${x.auto!.nrRej || x.auto!.id}: ${nazwaPrzegladu(x.typ)} — ${x.stan!.tekst}`), ''] : []),
    ...(dok.length ? ['DOKUMENTY KIEROWCÓW:', ...dok.map((d) => { const o = osoba.get(d.pracownikId)!; return `- ${o.nazwisko} ${o.imie}: ${nazwaDokumentu(d.typ)} do ${d.dataDo} — ${d.stan.tekst}`; }), ''] : []),
  ];
  if (!linie.length) return Response.json({ wyslano: false, powod: 'brak terminów do przypomnienia' });
  const tekst = `${linie.join('\n')}\nSzczegóły: ${process.env.APP_URL ?? ''}/flota/terminy`;
  const wyslano = await wyslijMail(process.env.FLOTA_EMAIL ?? '', `Flota MBPROFIT: ${wazne.length} terminów, ${przeglady.length} przeglądów, ${dok.length} dokumentów kierowców, ${pilneOtwarte.length} pilnych usterek`, tekst);
  return Response.json({ wyslano, terminy: wazne.length, przeglady: przeglady.length, dokumenty: dok.length, pilne: pilneOtwarte.length, podglad: wyslano ? undefined : tekst });
}

import { timingSafeEqual } from 'node:crypto';
import { inArray, desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { usterki, pojazdy } from '@/db/schema';
import { terminyDoPrzypomnienia, nazwaTerminu, OTWARTE_USTERKI } from '@/lib/flota';
import { wyslijMail } from '@/lib/poczta';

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
  const pilne = await db.select({ u: usterki, nrRej: pojazdy.nrRej }).from(usterki).innerJoin(pojazdy, eq(pojazdy.id, usterki.pojazdId))
    .where(inArray(usterki.status, OTWARTE_USTERKI)).orderBy(desc(usterki.utworzono));
  const pilneOtwarte = pilne.filter((x) => x.u.pilne);

  const linie = [
    ...(wazne.length ? ['TERMINY FLOTY:', ...wazne.map((t) => `- ${t.pojazd.nrRej} (${t.pojazd.marka} ${t.pojazd.model}): ${nazwaTerminu(t.typ)} do ${t.data_do} — ${t.stan.tekst}`), ''] : []),
    ...(pilneOtwarte.length ? ['PILNE USTERKI:', ...pilneOtwarte.map((x) => `- ${x.nrRej}: ${x.u.opis} (${x.u.zglosil})`), ''] : []),
  ];
  if (!linie.length) return Response.json({ wyslano: false, powod: 'brak terminów do przypomnienia' });
  const tekst = `${linie.join('\n')}\nSzczegóły: ${process.env.APP_URL ?? ''}/flota/terminy`;
  const wyslano = await wyslijMail(process.env.FLOTA_EMAIL ?? '', `Flota MBPROFIT: ${wazne.length} terminów, ${pilneOtwarte.length} pilnych usterek`, tekst);
  return Response.json({ wyslano, terminy: wazne.length, pilne: pilneOtwarte.length, podglad: wyslano ? undefined : tekst });
}

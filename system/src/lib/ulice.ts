import 'server-only';
import { sql } from 'drizzle-orm';
import { getDb } from '@/db';

/** Najczęstsze ulice z dotychczasowych zgłoszeń — podpowiedzi w formularzu */
export async function pobierzUlice(limit = 3000): Promise<string[]> {
  const db = await getDb();
  const r = (await db.execute(sql`select initcap(lower(trim(ulica))) as u, count(*) as n from zgloszenia where trim(ulica) <> '' group by 1 order by n desc limit ${limit}`)) as unknown as { rows: { u: string }[] };
  return r.rows.map((x) => x.u).sort((a, b) => a.localeCompare(b, 'pl'));
}

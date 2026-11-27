import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { zdjecia, zgloszenia } from '@/db/schema';
import { pobierzUzytkownika, pobierzKierowce } from '@/lib/auth';
import { odczytajZdjecie } from '@/lib/pliki';

export async function GET(_req: Request, ctx: RouteContext<'/api/zdjecia/[id]'>) {
  const { id } = await ctx.params;
  const db = await getDb();
  const [f] = await db.select({ plik: zdjecia.plik, kierowcaId: zgloszenia.kierowcaId }).from(zdjecia)
    .innerJoin(zgloszenia, eq(zgloszenia.id, zdjecia.zgloszenieId)).where(eq(zdjecia.id, Number(id) || 0));
  if (!f) return new Response('Nie znaleziono', { status: 404 });
  const biuro = await pobierzUzytkownika();
  if (!biuro) {
    const k = await pobierzKierowce();
    if (!k || k.id !== f.kierowcaId) return new Response('Brak dostępu', { status: 403 });
  }
  try {
    const { dane, typ } = await odczytajZdjecie(f.plik);
    return new Response(new Uint8Array(dane), { headers: { 'Content-Type': typ, 'Cache-Control': 'private, max-age=86400' } });
  } catch {
    return new Response('Brak pliku', { status: 404 });
  }
}

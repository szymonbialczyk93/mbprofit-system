import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { pojazdyPliki, naprawy, pojazdy } from '@/db/schema';
import { pobierzUzytkownika, pobierzSerwis } from '@/lib/auth';
import { odczytajZdjecie } from '@/lib/pliki';

/**
 * Dokumenty i zdjęcia pojazdów. Biuro: wszystkie. Serwis zewnętrzny: tylko zdjęcia usterek
 * i pliki dołączone do jego własnych wpisów (bez polis, umów, dowodów i faktur innych serwisów).
 */
export async function GET(_req: Request, ctx: RouteContext<'/api/pliki/[id]'>) {
  const biuro = await pobierzUzytkownika();
  const serwis = biuro ? null : await pobierzSerwis();
  if (!biuro && !serwis) return new Response('Brak dostępu', { status: 403 });
  const { id } = await ctx.params;
  const db = await getDb();
  const [f] = await db.select().from(pojazdyPliki).where(eq(pojazdyPliki.id, Number(id) || 0));
  if (!f) return new Response('Nie znaleziono', { status: 404 });
  const [auto] = await db.select({ ukryty: pojazdy.ukryty, status: pojazdy.status }).from(pojazdy).where(eq(pojazdy.id, f.pojazdId));
  // ukryty: tylko administrator; prywatny: administrator i serwis
  if (auto?.ukryty && biuro?.rola !== 'admin') return new Response('Brak dostępu', { status: 403 });
  if (auto?.status === 'prywatny' && biuro && biuro.rola !== 'admin') return new Response('Brak dostępu', { status: 403 });
  if (serwis) {
    const [n] = f.naprawaId ? await db.select({ serwisId: naprawy.serwisId }).from(naprawy).where(eq(naprawy.id, f.naprawaId)) : [];
    const wolno = !!f.usterkaId || (!!n && n.serwisId === serwis.id);
    if (!wolno) return new Response('Brak dostępu', { status: 403 });
  }
  try {
    const { dane, typ } = await odczytajZdjecie(f.plik);
    const nazwa = encodeURIComponent(f.nazwa || `plik-${f.id}`);
    return new Response(new Uint8Array(dane), { headers: { 'Content-Type': typ, 'Content-Disposition': `inline; filename*=UTF-8''${nazwa}`, 'Cache-Control': 'private, max-age=3600' } });
  } catch {
    return new Response('Brak pliku', { status: 404 });
  }
}

import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { pojazdyPliki } from '@/db/schema';
import { pobierzUzytkownika } from '@/lib/auth';
import { odczytajZdjecie } from '@/lib/pliki';

/** Dokumenty pojazdów — tylko dla zalogowanych użytkowników biura */
export async function GET(_req: Request, ctx: RouteContext<'/api/pliki/[id]'>) {
  if (!(await pobierzUzytkownika())) return new Response('Brak dostępu', { status: 403 });
  const { id } = await ctx.params;
  const [f] = await (await getDb()).select().from(pojazdyPliki).where(eq(pojazdyPliki.id, Number(id) || 0));
  if (!f) return new Response('Nie znaleziono', { status: 404 });
  try {
    const { dane, typ } = await odczytajZdjecie(f.plik);
    const nazwa = encodeURIComponent(f.nazwa || `plik-${f.id}`);
    return new Response(new Uint8Array(dane), { headers: { 'Content-Type': typ, 'Content-Disposition': `inline; filename*=UTF-8''${nazwa}`, 'Cache-Control': 'private, max-age=3600' } });
  } catch {
    return new Response('Brak pliku', { status: 404 });
  }
}

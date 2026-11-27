import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, eq, asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { zgloszenia, zdjecia } from '@/db/schema';
import { wymagajKierowcy } from '@/lib/auth';
import { pobierzSlowniki, nazwaZ } from '@/lib/slowniki';
import { OTWARTE, nrZgloszenia } from '@/lib/kategorie';
import { fmtData } from '@/lib/zgloszenia';
import { StatusZnacznik } from '@/components/status';
import { DodajZdjecie, Wynik } from '@/components/kierowca-klient';
import { oznaczWynik, potwierdzOdbior, komentarzKierowcy } from '../actions';

export const metadata = { title: 'Zgłoszenie' };

export default async function ZgloszenieKierowcy(props: PageProps<'/kierowca/[id]'>) {
  const k = await wymagajKierowcy();
  const { id } = await props.params;
  const db = await getDb();
  const [z] = await db.select().from(zgloszenia).where(and(eq(zgloszenia.id, Number(id) || 0), eq(zgloszenia.kierowcaId, k.id)));
  if (!z) notFound();
  const [slowniki, fotki] = await Promise.all([
    pobierzSlowniki(),
    db.select({ id: zdjecia.id }).from(zdjecia).where(eq(zdjecia.zgloszenieId, z.id)).orderBy(asc(zdjecia.kiedy)),
  ]);
  const adres = `${z.ulica} ${z.numer}`.trim();
  const nawigacja = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${adres}, ${z.miejscowosc || 'Kraków'}`)}`;
  const otwarte = (OTWARTE as string[]).includes(z.status);

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 p-4 pb-16">
      <Link href="/kierowca" className="inline-block py-1 text-sm text-zinc-600">← Moje zgłoszenia</Link>
      <section className="karta space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <h1 className="text-xl font-semibold leading-tight">{adres}</h1>
          <StatusZnacznik status={z.status} />
        </div>
        <p className="text-sm text-zinc-500">{z.miejscowosc} · sektor {z.sektor || '—'} · nr {nrZgloszenia(z)}</p>
        <a href={nawigacja} target="_blank" rel="noreferrer" className="przycisk w-full py-3 text-base">🧭 Nawiguj</a>
        <div>
          <p className="text-sm font-medium text-zinc-700">{nazwaZ(slowniki.kategoria, z.kategoria)}</p>
          <p className="mt-1 whitespace-pre-wrap">{z.opis}</p>
        </div>
        {z.uwagi && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900"><b>Uwagi:</b> {z.uwagi}</p>}
        <p className="text-xs text-zinc-500">Termin: {fmtData(z.termin) || '—'}</p>
      </section>

      {otwarte && (
        <section className="space-y-3">
          {(z.status === 'przekazane' || z.status === 'nowe') && (
            <form action={potwierdzOdbior}><input type="hidden" name="id" value={z.id} /><button className="przycisk-jasny w-full py-3 text-base">Przyjmuję — jadę</button></form>
          )}
          <Wynik id={z.id} powody={slowniki.powod} akcja={oznaczWynik} />
        </section>
      )}
      {!otwarte && <p className="karta p-4 text-center text-sm text-zinc-600">Zgłoszenie zamknięte{z.powod ? ` — powód: ${nazwaZ(slowniki.powod, z.powod)}` : ''}. Zdjęcie lub komentarz możesz jeszcze dodać.</p>}

      <section className="karta space-y-3 p-4">
        <DodajZdjecie id={z.id} />
        {fotki.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {fotki.map((f) => <img key={f.id} src={`/api/zdjecia/${f.id}`} alt="Zdjęcie do zgłoszenia" className="aspect-square w-full rounded object-cover" />)}
          </div>
        )}
        <form action={komentarzKierowcy} className="flex gap-2">
          <input type="hidden" name="id" value={z.id} />
          <input name="komentarz" className="pole py-3" placeholder="Komentarz dla biura" />
          <button className="przycisk-jasny">Wyślij</button>
        </form>
      </section>
    </main>
  );
}

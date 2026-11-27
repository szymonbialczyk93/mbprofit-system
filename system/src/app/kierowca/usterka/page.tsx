import Link from 'next/link';
import { asc, notInArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { pojazdy } from '@/db/schema';
import { wymagajKierowcy } from '@/lib/auth';
import { przydzialyKierowcy } from '@/lib/rozpiska';
import { POZA_FLOTA } from '@/lib/flota';
import { dzisISO } from '@/lib/zgloszenia';
import { FormUsterki } from './formularz';

export const metadata = { title: 'Zgłoś usterkę' };

export default async function UsterkaKierowcy() {
  const k = await wymagajKierowcy();
  const db = await getDb();
  const [auta, przydzial] = await Promise.all([
    db.select().from(pojazdy).where(notInArray(pojazdy.status, POZA_FLOTA)).orderBy(asc(pojazdy.nrRej)),
    przydzialyKierowcy(k.id, [dzisISO()]),
  ]);
  const moje = przydzial.find((p) => p.auto)?.auto;
  const domyslne = auta.find((a) => a.nrRej === moje)?.id ?? '';
  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 p-4 pb-16">
      <Link href="/kierowca" className="inline-block py-1 text-sm text-zinc-600">← Moje zgłoszenia</Link>
      <h1 className="text-lg font-semibold">Zgłoś usterkę auta</h1>
      <FormUsterki auta={auta.filter((a) => a.nrRej).map((a) => ({ id: a.id, etykieta: `${a.nrRej} · ${a.marka} ${a.model}` }))} domyslne={domyslne} />
    </main>
  );
}

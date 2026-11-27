import { notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { zgloszenia } from '@/db/schema';
import { FormularzZgloszenia } from '@/components/formularz-zgloszenia';
import { pobierzSlowniki, pobierzKierowcow, pobierzBrygadyMpo } from '@/lib/slowniki';
import { pobierzUlice } from '@/lib/ulice';
import { dzisISO } from '@/lib/zgloszenia';
import { nrZgloszenia } from '@/lib/kategorie';

export const metadata = { title: 'Edycja zgłoszenia' };

export default async function EdycjaZgloszenia(props: PageProps<'/zgloszenia/[id]/edycja'>) {
  const { id } = await props.params;
  const db = await getDb();
  const [z] = await db.select().from(zgloszenia).where(eq(zgloszenia.id, Number(id) || 0));
  if (!z) notFound();
  const [slowniki, kierowcy, brygady, ulice] = await Promise.all([pobierzSlowniki(), pobierzKierowcow(), pobierzBrygadyMpo(), pobierzUlice()]);
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-5 text-xl font-semibold">Edycja zgłoszenia {nrZgloszenia(z)}</h1>
      <FormularzZgloszenia slowniki={slowniki} kierowcy={kierowcy} brygady={brygady} ulice={ulice} dane={z} domyslnyTermin={dzisISO(1)} />
    </div>
  );
}

import Link from 'next/link';
import { wymagajKierowcy } from '@/lib/auth';
import { przydzialyKierowcy } from '@/lib/rozpiska';
import { dzisISO } from '@/lib/zgloszenia';
import { FormUsterki } from './formularz';

export const metadata = { title: 'Zgłoś usterkę' };

export default async function UsterkaKierowcy() {
  const k = await wymagajKierowcy();
  // podpowiedź: auto z dzisiejszej rozpiski (kierowca może wpisać inne)
  const przydzial = await przydzialyKierowcy(k.id, [dzisISO()]);
  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 p-4 pb-16">
      <Link href="/kierowca" className="inline-block py-1 text-sm text-zinc-600">← Moje zgłoszenia</Link>
      <h1 className="text-lg font-semibold">Zgłoś usterkę auta</h1>
      <FormUsterki tablica={przydzial.find((p) => p.auto)?.auto ?? ''} />
    </main>
  );
}

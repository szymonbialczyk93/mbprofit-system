import { connection } from 'next/server';
import { and, inArray, isNotNull, asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { pracownicy } from '@/db/schema';
import { FormularzKierowcy } from '@/app/logowanie/formularz';
import { porzadekOsob } from '@/lib/urlopy';
import { STATUSY_Z_DOSTEPEM } from '@/lib/pracownicy';

export const metadata = { title: 'Logowanie kierowcy' };

export default async function LogowanieKierowcy() {
  await connection(); // lista z bazy przy każdym wejściu (nie w czasie budowania)
  const db = await getDb();
  const lista = await db.select({ id: pracownicy.id, imie: pracownicy.imie, nazwisko: pracownicy.nazwisko, pseudonim: pracownicy.pseudonim })
    .from(pracownicy).where(and(isNotNull(pracownicy.pinHash), inArray(pracownicy.status, STATUSY_Z_DOSTEPEM))).orderBy(asc(pracownicy.nazwisko));
  const kierowcy = lista.sort(porzadekOsob).map((p) => ({ id: p.id, etykieta: `${p.nazwisko} ${p.imie}${p.pseudonim ? ` (${p.pseudonim})` : ''}`.trim() }));
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center p-5">
      <div className="mb-8 flex items-center gap-3">
        <img src="/ikona.svg" alt="" className="h-12 w-12" />
        <div>
          <h1 className="text-xl font-semibold">MBPROFIT</h1>
          <p className="text-zinc-500">Zgłoszenia dla kierowcy</p>
        </div>
      </div>
      {kierowcy.length ? <FormularzKierowcy kierowcy={kierowcy} /> : (
        <p className="karta p-5 text-zinc-600">Nikt nie ma jeszcze ustawionego PIN-u. Biuro nadaje PIN w zakładce <b>Słowniki → Pracownicy</b>.</p>
      )}
    </main>
  );
}

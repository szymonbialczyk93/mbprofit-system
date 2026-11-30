import Link from 'next/link';
import { and, eq, inArray, desc, gte, asc, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { zgloszenia } from '@/db/schema';
import { wymagajKierowcy } from '@/lib/auth';
import { OTWARTE, nrZgloszenia } from '@/lib/kategorie';
import { pobierzSlowniki, nazwaZ } from '@/lib/slowniki';
import { fmtData, dzisISO } from '@/lib/zgloszenia';
import { StatusZnacznik } from '@/components/status';
import { Odswiezanie } from '@/components/kierowca-klient';
import { wylogujKierowce } from '@/app/logowanie/actions';
import { przydzialyKierowcy } from '@/lib/rozpiska';
import { kluczePush } from '@/lib/push';
import { PowiadomieniaKierowcy } from '@/components/powiadomienia-kierowcy';

export const metadata = { title: 'Moje zgłoszenia' };

export default async function Kierowca() {
  const k = await wymagajKierowcy();
  const db = await getDb();
  const [otwarte, zrobione, slowniki, przydzialy] = await Promise.all([
    db.select().from(zgloszenia).where(and(eq(zgloszenia.kierowcaId, k.id), inArray(zgloszenia.status, OTWARTE)))
      .orderBy(asc(sql`coalesce(${zgloszenia.termin}, current_date)`), asc(zgloszenia.dataPrzyjecia)),
    db.select().from(zgloszenia).where(and(eq(zgloszenia.kierowcaId, k.id), inArray(zgloszenia.status, ['zrealizowane', 'niezrealizowane']), gte(zgloszenia.zmieniono, new Date(`${dzisISO()}T00:00:00`))))
      .orderBy(desc(zgloszenia.zmieniono)),
    pobierzSlowniki(),
    przydzialyKierowcy(k.id, [dzisISO(), dzisISO(1)]),
  ]);
  const dzis = dzisISO();
  return (
    <main className="mx-auto w-full max-w-md flex-1 p-4 pb-16">
      <Odswiezanie />
      <header className="mb-4 flex items-center gap-3">
        <img src="/ikona.svg" alt="" className="h-9 w-9" />
        <div className="flex-1">
          <p className="text-xs text-zinc-500">Zalogowany</p>
          <p className="font-semibold">{k.imie} {k.nazwisko}</p>
        </div>
        <Link href="/kierowca/usterka" className="przycisk-jasny px-2 py-1.5" title="Zgłoś usterkę auta">🔧</Link>
        <Link href="/kierowca/urlopy" className="przycisk-jasny px-2 py-1.5">🌴 Urlop</Link>
        <form action={wylogujKierowce}><button className="text-sm text-zinc-500 underline">Wyloguj</button></form>
      </header>

      <PowiadomieniaKierowcy klucz={kluczePush()?.publicKey ?? null} />

      {przydzialy.length > 0 && (
        <section className="mb-5 space-y-2">
          {przydzialy.sort((a, b) => a.data.localeCompare(b.data)).map((p) => (
            <div key={`${p.data}-${p.nazwa}`} className="rounded-lg bg-marka p-4 text-white">
              <p className="text-xs uppercase tracking-wide opacity-80">{p.data === dzis ? 'Dziś' : 'Jutro'} · {fmtData(p.data)}</p>
              <p className="mt-1 text-lg font-semibold">{p.sekcja}{p.nazwa && ` · ${p.nazwa}`}</p>
              <p className="text-sm">{p.auto ? <>Auto <b className="font-mono">{p.auto}</b></> : 'bez auta'}{p.jaKierowca ? ' · prowadzisz' : p.kierowca ? ` · kierowca: ${p.kierowca}` : ''}</p>
              {p.zespol.length > 0 && <p className="text-sm opacity-90">Z Tobą: {p.zespol.join(', ')}</p>}
              {p.uwagi && <p className="mt-1 text-sm opacity-90">Uwagi: {p.uwagi}</p>}
            </div>
          ))}
        </section>
      )}

      <h1 className="mb-3 text-lg font-semibold">Do zrobienia {otwarte.length > 0 && <span className="ml-1 rounded-full bg-marka px-2 py-0.5 text-sm text-white">{otwarte.length}</span>}</h1>
      <ul className="space-y-3">
        {otwarte.map((z) => {
          const pilne = z.termin && z.termin <= dzis;
          return (
            <li key={z.id}>
              <Link href={`/kierowca/${z.id}`} className={`karta block p-4 active:bg-zinc-50 ${pilne ? 'border-l-4 border-l-rose-500' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-lg font-semibold leading-tight">{z.ulica} {z.numer}</p>
                  <StatusZnacznik status={z.status} />
                </div>
                {z.miejscowosc !== 'Kraków' && <p className="text-sm text-zinc-500">{z.miejscowosc}</p>}
                <p className="mt-1 text-sm font-medium text-zinc-700">{nazwaZ(slowniki.kategoria, z.kategoria)}</p>
                <p className="mt-1 line-clamp-2 text-sm text-zinc-600">{z.opis}</p>
                <p className="mt-2 text-xs text-zinc-500">nr {nrZgloszenia(z)} · termin {fmtData(z.termin) || '—'}{pilne && <b className="text-rose-600"> · dziś!</b>}</p>
              </Link>
            </li>
          );
        })}
        {!otwarte.length && <li className="karta p-6 text-center text-zinc-500">Brak zgłoszeń do zrobienia 👍<br /><span className="text-xs">Lista odświeża się automatycznie.</span></li>}
      </ul>

      {zrobione.length > 0 && (
        <>
          <h2 className="mb-2 mt-8 text-sm font-semibold text-zinc-600">Dziś zamknięte ({zrobione.length})</h2>
          <ul className="space-y-2">
            {zrobione.map((z) => (
              <li key={z.id}><Link href={`/kierowca/${z.id}`} className="flex items-center justify-between rounded-md bg-white px-3 py-2 text-sm"><span>{z.ulica} {z.numer}</span><StatusZnacznik status={z.status} /></Link></li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

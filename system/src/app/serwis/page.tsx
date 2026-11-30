import Link from 'next/link';
import { and, asc, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { pojazdy, usterki } from '@/db/schema';
import { wymagajSerwisu } from '@/lib/auth';
import { POZA_FLOTA, OTWARTE_USTERKI, stanTerminu } from '@/lib/flota';
import { otwarteWizyty, statusWizyty } from '@/lib/serwis';
import { fmtData, fmtDataCzas } from '@/lib/zgloszenia';
import { zmienStan } from './actions';

export const metadata = { title: 'Serwis — pojazdy' };

const klucz = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '');

export default async function SerwisStart(props: PageProps<'/serwis'>) {
  const u = await wymagajSerwisu();
  const sp = await props.searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim() : '';
  const db = await getDb();
  const [auta, wizyty, ust] = await Promise.all([
    db.select({ id: pojazdy.id, nrRej: pojazdy.nrRej, marka: pojazdy.marka, model: pojazdy.model, rodzaj: pojazdy.rodzaj, status: pojazdy.status, dataBadania: pojazdy.dataBadania })
      .from(pojazdy).where(and(notInArray(pojazdy.status, POZA_FLOTA), eq(pojazdy.ukryty, false))).orderBy(asc(pojazdy.nrRej)),
    otwarteWizyty(),
    db.select({ id: usterki.pojazdId, n: sql<number>`count(*)::int`, pilne: sql<number>`count(*) filter (where ${usterki.pilne})::int` })
      .from(usterki).where(inArray(usterki.status, OTWARTE_USTERKI)).groupBy(usterki.pojazdId),
  ]);
  const moje = wizyty.filter((w) => w.serwisId === u.id);
  const wizytaAuta = new Map(wizyty.map((w) => [w.pojazdId, w]));
  const qk = klucz(q), ql = q.toLowerCase();
  const lista = auta.filter((a) => !q || klucz(a.nrRej).includes(qk) || `${a.marka} ${a.model}`.toLowerCase().includes(ql))
    .sort((a, b) => (a.nrRej ? 0 : 1) - (b.nrRej ? 0 : 1)); // bez numeru rejestracyjnego (np. maszyny) na końcu
  const auto = (id: string) => auta.find((a) => a.id === id);

  return (
    <div className="space-y-6">
      <section>
        <h1 className="mb-3 text-lg font-semibold">Auta w Twoim serwisie {moje.length > 0 && <span className="text-zinc-500">({moje.length})</span>}</h1>
        {moje.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {moje.map((w) => {
              const a = auto(w.pojazdId);
              const st = statusWizyty(w.status);
              return (
                <li key={w.id} className="karta p-4">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/serwis/${w.pojazdId}`} className="text-lg font-semibold text-marka hover:underline">{a?.nrRej ?? w.pojazdId}</Link>
                    <span className={`rounded-full px-2 py-0.5 text-xs ${st.kolor}`}>{st.nazwa}</span>
                  </div>
                  <p className="text-sm text-zinc-600">{a?.marka} {a?.model}</p>
                  <p className="mt-1 text-xs text-zinc-500">przyjęte {fmtDataCzas(w.przyjeto)}{w.gotowe && ` · gotowe ${fmtDataCzas(w.gotowe)}`}</p>
                  {w.opis && <p className="mt-1 text-sm">{w.opis}</p>}
                  <form action={zmienStan} className="mt-3 flex gap-2">
                    <input type="hidden" name="wizyta" value={w.id} />
                    {w.status === 'w_serwisie'
                      ? <button name="status" value="gotowy" className="przycisk">✓ Gotowe do odbioru</button>
                      : <button name="status" value="w_serwisie" className="przycisk-jasny">Cofnij: jeszcze w naprawie</button>}
                    <Link href={`/serwis/${w.pojazdId}`} className="przycisk-jasny">Wpisz prace</Link>
                  </form>
                </li>
              );
            })}
          </ul>
        ) : <p className="karta p-4 text-sm text-zinc-500">Nie masz teraz przyjętych aut. Znajdź auto poniżej i otwórz je, żeby przyjąć je do serwisu lub dopisać historię.</p>}
      </section>

      <section>
        <h2 className="mb-2 text-lg font-semibold">Flota MBPROFIT</h2>
        <form className="mb-3 flex gap-2">
          <input name="q" defaultValue={q} className="pole max-w-xs py-2.5 text-base" placeholder="nr rejestracyjny, np. KR 7LF07" aria-label="Szukaj pojazdu" autoCapitalize="characters" />
          <button className="przycisk-jasny">Szukaj</button>
          {q && <Link href="/serwis" className="self-center text-sm text-zinc-500 underline">wszystkie</Link>}
        </form>
        <div className="karta overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-zinc-50 text-left text-xs text-zinc-500"><tr>
              <th className="px-3 py-2">Nr rej.</th><th className="px-3 py-2">Pojazd</th><th className="px-3 py-2">Stan</th><th className="px-3 py-2">Badanie techniczne</th><th className="px-3 py-2">Usterki</th>
            </tr></thead>
            <tbody>
              {lista.map((a) => {
                const w = wizytaAuta.get(a.id);
                const bt = stanTerminu(a.dataBadania);
                const us = ust.find((x) => x.id === a.id);
                return (
                  <tr key={a.id} className="border-b border-zinc-100 hover:bg-zinc-50">
                    <td className="whitespace-nowrap px-3 py-2 font-medium"><Link href={`/serwis/${a.id}`} className="text-marka hover:underline">{a.nrRej || a.id}</Link></td>
                    <td className="px-3 py-2">{a.marka} {a.model}<span className="block text-xs text-zinc-500">{a.rodzaj}</span></td>
                    <td className="px-3 py-2 text-xs">{w ? <span className={`rounded-full px-2 py-0.5 ${statusWizyty(w.status).kolor}`}>{statusWizyty(w.status).nazwa}{w.serwisId === u.id ? ' (u Ciebie)' : ''}</span> : <span className="text-zinc-500">w pracy</span>}</td>
                    <td className="whitespace-nowrap px-3 py-2">{a.dataBadania ? fmtData(a.dataBadania) : '—'}{a.dataBadania && <span className={`block text-xs ${bt.kolor}`}>{bt.tekst}</span>}</td>
                    <td className="px-3 py-2">{us ? <span className={us.pilne ? 'font-semibold text-rose-700' : 'text-amber-700'}>{us.n}{us.pilne ? ' (pilne)' : ''}</span> : ''}</td>
                  </tr>
                );
              })}
              {!lista.length && <tr><td colSpan={5} className="px-3 py-4 text-zinc-500">Nie znaleziono pojazdu „{q}”.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

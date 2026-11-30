import Link from 'next/link';
import { and, asc, notInArray } from 'drizzle-orm';
import { wymagajBiura } from '@/lib/auth';
import { getDb } from '@/db';
import { pojazdy } from '@/db/schema';
import { POZA_FLOTA, widocznePojazdy } from '@/lib/flota';
import { przegladyPojazdow } from '@/lib/przeglady';
import { KOLOR_STANU, nazwaPrzegladu } from '@/lib/przeglady-stan';
import { problemEtoll } from '@/lib/dokumenty-kierowcow';
import { fmtData } from '@/lib/zgloszenia';

export const metadata = { title: 'Flota — przeglądy okresowe' };

const KOLEJNOSC = { po: 0, wkrotce: 1, brak: 2, ok: 3 } as const;

export default async function Przeglady(props: PageProps<'/flota/przeglady'>) {
  const sp = await props.searchParams;
  const wszystkie = sp.pokaz === 'wszystkie';
  const admin = (await wymagajBiura()).rola === 'admin';
  const db = await getDb();
  const [auta, plan] = await Promise.all([
    db.select().from(pojazdy).where(and(notInArray(pojazdy.status, POZA_FLOTA), widocznePojazdy(admin))).orderBy(asc(pojazdy.nrRej)),
    przegladyPojazdow(undefined, { tylkoFlota: true, zUkrytymi: admin }),
  ]);
  const mapa = new Map(auta.map((a) => [a.id, a]));
  const wiersze = [...plan.entries()].filter(([id]) => mapa.has(id))
    .flatMap(([id, lista]) => lista.map((x) => ({ ...x, auto: mapa.get(id)! })))
    .filter((x) => wszystkie || (x.stan && x.stan.kod !== 'ok'))
    .sort((a, b) => KOLEJNOSC[a.stan?.kod ?? 'ok'] - KOLEJNOSC[b.stan?.kod ?? 'ok'] || (a.stan?.dniDo ?? 1e9) - (b.stan?.dniDo ?? 1e9));
  const bezPlanu = auta.filter((a) => !plan.has(a.id) && /CIĘŻAROWY|SPECJALNY/i.test(a.rodzaj));
  const etoll = auta.map((a) => ({ a, problem: problemEtoll(a) })).filter((x) => x.problem);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-zinc-600">Wymiany olejów należne po czasie albo po kilometrach (co pierwsze). Interwały ustawia administrator w karcie pojazdu.</p>
        <Link href={wszystkie ? '/flota/przeglady' : '/flota/przeglady?pokaz=wszystkie'} className="ml-auto rounded-md border border-zinc-200 bg-white px-2 py-1 text-sm">{wszystkie ? 'tylko do zrobienia' : 'pokaż wszystkie'}</Link>
      </div>
      <div className="karta overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-zinc-50 text-left text-xs text-zinc-500"><tr>
            <th className="px-3 py-2">Pojazd</th><th className="px-3 py-2">Przegląd</th><th className="px-3 py-2">Ostatnia wymiana</th><th className="px-3 py-2">Następna</th><th className="px-3 py-2">Stan</th><th className="px-3 py-2 text-right">Przebieg auta</th>
          </tr></thead>
          <tbody>
            {wiersze.map((x) => (
              <tr key={`${x.auto.id}-${x.typ}`} className={`border-b border-zinc-100 ${x.stan?.kod === 'po' ? 'bg-rose-50' : ''}`}>
                <td className="px-3 py-2"><Link href={`/flota/${x.auto.id}`} className="font-medium text-marka hover:underline">{x.auto.nrRej || x.auto.id}</Link> <span className="text-zinc-500">{x.auto.marka} {x.auto.model}</span></td>
                <td className="px-3 py-2">{nazwaPrzegladu(x.typ)}<span className="block text-xs text-zinc-500">{[x.interwalKm && `co ${x.interwalKm.toLocaleString('pl-PL')} km`, x.interwalMies && `co ${x.interwalMies} mies.`].filter(Boolean).join(' / ')}</span></td>
                <td className="px-3 py-2 text-zinc-600">{x.ostatnia ? `${fmtData(x.ostatnia.data)}${x.ostatnia.km !== null ? ` · ${x.ostatnia.km.toLocaleString('pl-PL')} km` : ''}` : '—'}</td>
                <td className="px-3 py-2 text-zinc-600">{x.stan && [x.stan.nastepnaData && fmtData(x.stan.nastepnaData), x.stan.nastepneKm !== null && `${x.stan.nastepneKm.toLocaleString('pl-PL')} km`].filter(Boolean).join(' / ')}</td>
                <td className={`px-3 py-2 ${x.stan ? KOLOR_STANU[x.stan.kod] : ''}`}>{x.stan?.tekst}</td>
                <td className="px-3 py-2 text-right tabular-nums text-zinc-600">{x.auto.przebieg ? `${x.auto.przebieg.toLocaleString('pl-PL')} km` : '—'}{x.auto.przebiegData && <span className="block text-xs text-zinc-400">{fmtData(x.auto.przebiegData)}</span>}</td>
              </tr>
            ))}
            {!wiersze.length && <tr><td colSpan={6} className="px-3 py-4 text-zinc-500">{plan.size ? 'Wszystkie przeglądy w terminie.' : 'Nie ustawiono jeszcze interwałów. Administrator ustawia je w karcie pojazdu (sekcja „Przeglądy okresowe”).'}</td></tr>}
          </tbody>
        </table>
      </div>
      {bezPlanu.length > 0 && <p className="text-xs text-zinc-500">Pojazdy ciężarowe i specjalne bez ustawionych interwałów: {bezPlanu.length}.</p>}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">e-TOLL do uzupełnienia ({etoll.length})</h2>
        <p className="text-xs text-zinc-500">Obowiązek dla pojazdów o DMC powyżej 3,5 t. Sposób rozliczania (OBU, aplikacja, ZSL) i numer urządzenia przypisuje się w danych pojazdu. Pojazdy ciężarowe bez wpisanego DMC wymagają sprawdzenia.</p>
        {etoll.length > 0 && (
          <div className="karta flex flex-wrap gap-2 p-3 text-sm">
            {etoll.map(({ a, problem }) => <Link key={a.id} href={`/flota/${a.id}`} title={problem!} className={`rounded-md border px-2 py-0.5 ${problem!.startsWith('brak') ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>{a.nrRej || a.id}</Link>)}
          </div>
        )}
      </section>
    </div>
  );
}

import Link from 'next/link';
import { listaZgloszen, licznikiWidokow, NA_STRONE, dniOd, fmtData, type Filtry } from '@/lib/zgloszenia';
import { pobierzSlowniki, nazwaZ } from '@/lib/slowniki';
import { nrZgloszenia, OTWARTE } from '@/lib/kategorie';
import { StatusZnacznik } from '@/components/status';

export const metadata = { title: 'Zgłoszenia' };

const WIDOKI = [
  { kod: 'otwarte', nazwa: 'Otwarte' }, { kod: 'zalegle', nazwa: 'Zaległe' }, { kod: 'nowe', nazwa: 'Nieprzypisane' },
  { kod: 'zrealizowane', nazwa: 'Zrealizowane' }, { kod: 'niezrealizowane', nazwa: 'Niezrealizowane' }, { kod: 'wszystkie', nazwa: 'Wszystkie' },
];

export default async function Zgloszenia(props: PageProps<'/zgloszenia'>) {
  const sp = await props.searchParams;
  const f: Filtry = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const widok = f.widok || 'otwarte';
  const [{ rows, ile, strona }, liczniki, slowniki] = await Promise.all([listaZgloszen(f), licznikiWidokow(), pobierzSlowniki()]);
  const stron = Math.max(1, Math.ceil(ile / NA_STRONE));
  const link = (zmiany: Partial<Filtry>) => {
    const p = new URLSearchParams(Object.entries({ ...f, strona: undefined, ...zmiany }).filter(([, v]) => v) as [string, string][]);
    return `/zgloszenia?${p}`;
  };
  const licznik = (kod: string) => (kod === 'otwarte' ? liczniki.otwarte : kod === 'zalegle' ? liczniki.zalegle : kod === 'nowe' ? liczniki.nowe : null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">Zgłoszenia</h1>
        <a href={`/api/eksport/zgloszenia?${new URLSearchParams(Object.entries({ ...f, widok, strona: undefined }).filter(([, v]) => v) as [string, string][])}`}
          className="przycisk-jasny ml-auto" title="Pobierz zgłoszenia z bieżącymi filtrami (plik otwiera się w Excelu)">⬇ Eksport do Excela</a>
        <Link href="/zgloszenia/nowe" className="przycisk">+ Nowe zgłoszenie</Link>
      </div>

      <nav className="flex flex-wrap gap-1 border-b border-zinc-200">
        {WIDOKI.map((w) => {
          const n = licznik(w.kod);
          const akt = widok === w.kod;
          return (
            <Link key={w.kod} href={link({ widok: w.kod })} aria-current={akt ? 'page' : undefined}
              className={`-mb-px border-b-2 px-3 py-2 text-sm ${akt ? 'border-marka font-medium text-marka' : 'border-transparent text-zinc-600 hover:text-zinc-900'}`}>
              {w.nazwa}{n !== null && <span className={`ml-1.5 rounded-full px-1.5 text-xs ${w.kod === 'zalegle' && n ? 'bg-rose-100 text-rose-700' : 'bg-zinc-100 text-zinc-600'}`}>{n}</span>}
            </Link>
          );
        })}
      </nav>

      <form className="flex flex-wrap items-end gap-2" action="/zgloszenia">
        <input type="hidden" name="widok" value={widok} />
        <div className="min-w-56 flex-1">
          <label className="etykieta" htmlFor="q">Szukaj (adres, opis, nr, brygada)</label>
          <input id="q" name="q" className="pole" defaultValue={f.q} placeholder="np. Pleszowska, 125/2026, 32BR" />
        </div>
        <div>
          <label className="etykieta" htmlFor="odbiorca">Odbiorca</label>
          <select id="odbiorca" name="odbiorca" className="pole" defaultValue={f.odbiorca ?? ''}>
            <option value="">wszyscy</option><option value="wewnetrzny">nasi kierowcy</option><option value="mpo">brygady MPO</option><option value="inny">inni</option>
          </select>
        </div>
        <div>
          <label className="etykieta" htmlFor="sektor">Sektor</label>
          <select id="sektor" name="sektor" className="pole" defaultValue={f.sektor ?? ''}>
            <option value="">wszystkie</option>{slowniki.sektor.map((s) => <option key={s.kod} value={s.kod}>{s.kod}</option>)}
          </select>
        </div>
        <div>
          <label className="etykieta" htmlFor="kategoria">Kategoria</label>
          <select id="kategoria" name="kategoria" className="pole" defaultValue={f.kategoria ?? ''}>
            <option value="">wszystkie</option>{slowniki.kategoria.map((s) => <option key={s.kod} value={s.kod}>{s.nazwa}</option>)}
          </select>
        </div>
        <div><label className="etykieta" htmlFor="od">Od</label><input id="od" name="od" type="date" className="pole" defaultValue={f.od} /></div>
        <div><label className="etykieta" htmlFor="do">Do</label><input id="do" name="do" type="date" className="pole" defaultValue={f.do} /></div>
        <button className="przycisk-jasny">Filtruj</button>
        {(f.q || f.odbiorca || f.sektor || f.kategoria || f.od || f.do) && <Link href={link({ q: '', odbiorca: '', sektor: '', kategoria: '', od: '', do: '' })} className="py-2 text-sm text-zinc-500 underline">wyczyść</Link>}
      </form>

      <div className="karta overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-left text-xs text-zinc-500">
            <tr>
              <th className="px-3 py-2 font-medium">Nr</th><th className="px-3 py-2 font-medium">Przyjęte</th><th className="px-3 py-2 font-medium">Adres</th>
              <th className="px-3 py-2 font-medium">Sektor</th><th className="px-3 py-2 font-medium">Kategoria / opis</th><th className="px-3 py-2 font-medium">Odbiorca</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ z, kImie, kNazwisko, kPseudo }) => {
              const otwarte = (OTWARTE as string[]).includes(z.status);
              const dni = dniOd(z.dataPrzyjecia);
              const poTerminie = otwarte && (z.termin ? z.termin < new Date().toISOString().slice(0, 10) : dni > 2);
              return (
                <tr key={z.id} className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50">
                  <td className="px-3 py-2 font-mono text-xs"><Link href={`/zgloszenia/${z.id}`} className="text-marka underline-offset-2 hover:underline">{nrZgloszenia(z)}</Link></td>
                  <td className="whitespace-nowrap px-3 py-2 text-zinc-600">{fmtData(z.dataPrzyjecia)}{otwarte && <span className={`ml-1 text-xs ${poTerminie ? 'font-medium text-rose-600' : 'text-zinc-400'}`}>· {dni} d</span>}</td>
                  <td className="px-3 py-2"><Link href={`/zgloszenia/${z.id}`} className="font-medium hover:underline">{z.ulica} {z.numer}</Link>{z.miejscowosc && z.miejscowosc !== 'Kraków' && <span className="text-zinc-500">, {z.miejscowosc}</span>}</td>
                  <td className="px-3 py-2 text-zinc-600">{z.sektor}</td>
                  <td className="max-w-md px-3 py-2"><span className="text-zinc-500">{nazwaZ(slowniki.kategoria, z.kategoria)}</span><div className="truncate" title={z.opis}>{z.opis}</div></td>
                  <td className="whitespace-nowrap px-3 py-2 text-zinc-700">
                    {z.odbiorcaTyp === 'mpo' ? <span title="brygada MPO">MPO · {z.odbiorcaKod}</span>
                      : z.kierowcaId ? <span>{kNazwisko} {kImie}{kPseudo && <span className="text-zinc-400"> ({kPseudo})</span>}</span>
                      : z.odbiorcaTyp === 'inny' ? z.odbiorcaKod : <span className="text-zinc-400">{z.zImportu ? 'MBPROFIT' : '—'}</span>}
                  </td>
                  <td className="px-3 py-2"><StatusZnacznik status={z.status} /></td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={7} className="px-3 py-10 text-center text-zinc-500">Brak zgłoszeń dla wybranych filtrów.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-zinc-600">
        <span>{ile} zgłoszeń</span>
        {stron > 1 && (
          <div className="flex items-center gap-2">
            {strona > 1 && <Link className="przycisk-jasny py-1" href={link({ strona: String(strona - 1) })}>← Poprzednia</Link>}
            <span>strona {strona} z {stron}</span>
            {strona < stron && <Link className="przycisk-jasny py-1" href={link({ strona: String(strona + 1) })}>Następna →</Link>}
          </div>
        )}
      </div>
    </div>
  );
}

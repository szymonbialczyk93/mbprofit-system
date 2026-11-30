import Link from 'next/link';
import { pobierzRozpiske, poprzedniaRozpiska, daneDoEdytora, listaRozpisek, pobierzSekcje } from '@/lib/rozpiska';
import { dzienTygodnia, swieto, weekend } from '@/lib/dni-robocze';
import { dzisISO, fmtData } from '@/lib/zgloszenia';
import { EdytorRozpiski } from './edytor';
import { utworzRozpiske, usunRozpiske } from './actions';

export const metadata = { title: 'Rozpiska dzienna' };

const DNI = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];

export default async function Rozpiska(props: PageProps<'/rozpiska'>) {
  const sp = await props.searchParams;
  const jutro = dzisISO(1);
  const data = typeof sp.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sp.data) ? sp.data : jutro;
  const przes = (n: number) => new Date(Date.parse(`${data}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  const [r, poprz, ostatnie] = await Promise.all([pobierzRozpiske(data), poprzedniaRozpiska(data), listaRozpisek()]);
  const dzien = DNI[new Date(`${data}T00:00:00Z`).getUTCDay()];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">Rozpiska</h1>
        <div className="flex items-center gap-1">
          <Link href={`/rozpiska?data=${przes(-1)}`} className="przycisk-jasny px-3" aria-label="Poprzedni dzień">←</Link>
          <form className="flex items-center gap-1"><input type="date" name="data" defaultValue={data} className="pole w-40" aria-label="Data" /><button className="przycisk-jasny px-3">Idź</button></form>
          <Link href={`/rozpiska?data=${przes(1)}`} className="przycisk-jasny px-3" aria-label="Następny dzień">→</Link>
        </div>
        <span className="font-medium">{fmtData(data)} · {dzien}{(weekend(data) || swieto(data)) && <span className="ml-2 rounded bg-zinc-200 px-1.5 text-xs">{swieto(data) ?? 'weekend'}</span>}</span>
        {data !== jutro && <Link href="/rozpiska" className="text-sm text-marka underline">jutro</Link>}
        <Link href="/rozpiska/sekcje" className="ml-auto text-sm text-marka underline">Sekcje</Link>
        <Link href="/rozpiska/obecnosci" className="text-sm text-marka underline">Historia obecności →</Link>
      </div>

      {r ? (
        <>
          <EdytorRozpiski key={data} data={data} dzienTyg={dzienTygodnia(data)} status={r.status} wiersze={r.wiersze} sekcje={await pobierzSekcje()} {...await daneDoEdytora(data)} />
          <form action={usunRozpiske} className="text-right"><input type="hidden" name="data" value={data} /><button className="text-xs text-rose-600 underline">usuń rozpiskę z tego dnia (tylko administrator)</button></form>
        </>
      ) : (
        <div className="karta max-w-xl space-y-4 p-6">
          <p>Brak rozpiski na <b>{fmtData(data)}</b>.</p>
          <div className="flex flex-wrap gap-3">
            {poprz && (
              <form action={utworzRozpiske}>
                <input type="hidden" name="data" value={data} /><input type="hidden" name="zrodlo" value={poprz} />
                <button className="przycisk">Utwórz jako kopię z {fmtData(poprz)}</button>
              </form>
            )}
            <form action={utworzRozpiske}><input type="hidden" name="data" value={data} /><button className="przycisk-jasny">Utwórz pustą</button></form>
          </div>
          <p className="text-sm text-zinc-500">Kopia przenosi rejony, auta i składy. Osoby, które w nowym dniu są nieobecne, zostaną podświetlone — można je usunąć jednym kliknięciem.</p>
        </div>
      )}

      {ostatnie.length > 0 && (
        <section className="text-sm text-zinc-600">
          <h2 className="mb-1 text-xs font-medium uppercase tracking-wide text-zinc-500">Ostatnie rozpiski</h2>
          <div className="flex flex-wrap gap-2">
            {ostatnie.map((o) => (
              <Link key={o.data} href={`/rozpiska?data=${o.data}`} className={`rounded-md border px-2 py-1 ${o.data === data ? 'border-marka bg-marka-jasna' : 'border-zinc-200 bg-white hover:bg-zinc-50'}`}>
                {fmtData(o.data)} <span className="text-xs text-zinc-500">{o.status === 'opublikowana' ? '✓' : 'robocza'} · {o.ile}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

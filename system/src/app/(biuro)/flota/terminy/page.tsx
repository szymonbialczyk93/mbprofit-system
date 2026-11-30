import Link from 'next/link';
import { terminyDoPrzypomnienia, nazwaTerminu, statusPojazdu } from '@/lib/flota';
import { fmtData } from '@/lib/zgloszenia';
import { wymagajBiura } from '@/lib/auth';

export const metadata = { title: 'Flota — terminy' };

export default async function Terminy(props: PageProps<'/flota/terminy'>) {
  const sp = await props.searchParams;
  const dni = [30, 60, 90].includes(Number(sp.dni)) ? Number(sp.dni) : 60;
  const lista = await terminyDoPrzypomnienia(dni, (await wymagajBiura()).rola === 'admin');
  const smtp = !!process.env.SMTP_HOST;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-zinc-600">Terminy po czasie i kończące się w ciągu</p>
        {[30, 60, 90].map((d) => <Link key={d} href={`/flota/terminy?dni=${d}`} className={`rounded-md border px-2 py-1 text-sm ${d === dni ? 'border-marka bg-marka-jasna' : 'border-zinc-200 bg-white'}`}>{d} dni</Link>)}
        <span className="ml-auto text-xs text-zinc-500">Przypomnienia e-mail: {smtp ? 'włączone (30, 14, 7 dni przed terminem)' : 'nieskonfigurowane — uruchomimy przy wdrożeniu na serwer'}</span>
      </div>
      <div className="karta overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-zinc-50 text-left text-xs text-zinc-500"><tr><th className="px-3 py-2">Termin</th><th className="px-3 py-2">Pojazd</th><th className="px-3 py-2">Rodzaj</th><th className="px-3 py-2">Stan</th><th className="px-3 py-2">Firma / nr</th></tr></thead>
          <tbody>
            {lista.map((t) => (
              <tr key={t.id} className={`border-b border-zinc-100 ${t.stan.kod === 'po' ? 'bg-rose-50' : ''}`}>
                <td className="whitespace-nowrap px-3 py-2 font-medium">{fmtData(t.data_do)}</td>
                <td className="px-3 py-2"><Link href={`/flota/${t.pojazd_id}`} className="font-medium text-marka hover:underline">{t.pojazd.nrRej}</Link> <span className="text-zinc-500">{t.pojazd.marka} {t.pojazd.model}</span>
                  {t.pojazd.status !== 'aktywny' && <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${statusPojazdu(t.pojazd.status).kolor}`}>{statusPojazdu(t.pojazd.status).nazwa}</span>}</td>
                <td className="px-3 py-2">{nazwaTerminu(t.typ)}</td>
                <td className={`px-3 py-2 ${t.stan.kolor}`}>{t.stan.tekst}</td>
                <td className="px-3 py-2 text-zinc-600">{[t.firma, t.numer].filter(Boolean).join(' · ')}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={5} className="px-3 py-8 text-center text-zinc-500">Brak terminów w tym okresie.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-zinc-500">Brak dat OC u większości pojazdów — po uzupełnieniu (karta pojazdu → Terminy → OC) pojawią się tutaj automatycznie.</p>
    </div>
  );
}

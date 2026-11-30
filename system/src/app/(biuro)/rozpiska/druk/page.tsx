import { notFound } from 'next/navigation';
import { pobierzRozpiske, daneDoEdytora, pobierzSekcje } from '@/lib/rozpiska';
import { osobyWiersza } from '@/lib/rozpiska-walidacja';
import { fmtData } from '@/lib/zgloszenia';
import { DrukujAuto } from './drukuj';

export const metadata = { title: 'Rozpiska — wydruk' };
const DNI = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];

export default async function Druk(props: PageProps<'/rozpiska/druk'>) {
  const sp = await props.searchParams;
  const data = typeof sp.data === 'string' ? sp.data : '';
  const r = await pobierzRozpiske(data);
  if (!r) notFound();
  const { osoby, pojazdy, nieob } = await daneDoEdytora(data);
  const os = new Map(osoby.map((o) => [o.id, o.etykieta.split(' — ')[0]]));
  const au = new Map(pojazdy.map((p) => [p.id, p.nrRej]));
  const nieobecni = osoby.filter((o) => nieob[o.id]);
  return (
    <div className="mx-auto max-w-4xl bg-white p-6 text-sm print:p-0">
      <DrukujAuto />
      <h1 className="text-xl font-bold">ROZPISKA — {fmtData(data)} ({DNI[new Date(`${data}T00:00:00Z`).getUTCDay()]})</h1>
      <p className="mb-4 text-xs text-zinc-500">{r.status === 'opublikowana' ? `opublikowana: ${r.opublikowal}` : 'wersja robocza'}</p>
      <div className="columns-2 gap-6 print:columns-2">
        {(await pobierzSekcje()).map((s) => {
          const ws = r.wiersze.filter((w) => w.sekcja === s.kod && (w.pojazdId || osobyWiersza(w).length));
          if (!ws.length) return null;
          return (
            <section key={s.kod} className="mb-4 break-inside-avoid">
              <h2 className="mb-1 border-b border-black font-bold uppercase">{s.nazwa}</h2>
              <table className="w-full">
                <tbody>
                  {ws.map((w) => (
                    <tr key={w.klucz} className="border-b border-zinc-300 align-top">
                      <td className="w-14 py-0.5 pr-2 font-semibold">{w.nazwa}</td>
                      <td className="w-24 py-0.5 pr-2 font-mono text-xs">{w.pojazdId ? au.get(w.pojazdId) : ''}</td>
                      <td className="py-0.5">{osobyWiersza(w).map((id) => os.get(id) ?? id).join(' + ')}{w.uwagi && <span className="text-zinc-600"> ({w.uwagi})</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          );
        })}
      </div>
      {nieobecni.length > 0 && <p className="mt-4"><b>Nieobecni:</b> {nieobecni.map((o) => `${os.get(o.id)} (${nieob[o.id].typ})`).join(', ')}</p>}
    </div>
  );
}

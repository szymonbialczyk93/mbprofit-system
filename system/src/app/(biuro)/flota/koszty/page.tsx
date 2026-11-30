import Link from 'next/link';
import { and, gte, lte } from 'drizzle-orm';
import { getDb } from '@/db';
import { pojazdy, naprawy, pojazdyTerminy } from '@/db/schema';
import { nazwaKategorii, zl, widocznePojazdy } from '@/lib/flota';
import { wymagajBiura } from '@/lib/auth';
import { Slupki } from '@/components/slupki';

export const metadata = { title: 'Flota — koszty' };

export default async function Koszty(props: PageProps<'/flota/koszty'>) {
  const sp = await props.searchParams;
  const rok = Number(typeof sp.rok === 'string' ? sp.rok : '') || new Date().getFullYear();
  const od = `${rok}-01-01`, doD = `${rok}-12-31`;
  const admin = (await wymagajBiura()).rola === 'admin';
  const db = await getDb();
  const [auta, lista, terminy] = await Promise.all([
    db.select().from(pojazdy).where(widocznePojazdy(admin)),
    db.select().from(naprawy).where(and(gte(naprawy.data, od), lte(naprawy.data, doD))),
    db.select().from(pojazdyTerminy).where(and(gte(pojazdyTerminy.dataOd, od), lte(pojazdyTerminy.dataOd, doD))),
  ]);
  type W = { id: string; naprawy: number; ile: number; terminy: number; km: number[] };
  const m = new Map<string, W>();
  const w = (id: string) => { const x = m.get(id) ?? { id, naprawy: 0, ile: 0, terminy: 0, km: [] }; m.set(id, x); return x; };
  const kat = new Map<string, number>();
  const widoczne = new Set(auta.map((a) => a.id));
  for (const n of lista.filter((x) => widoczne.has(x.pojazdId))) { const x = w(n.pojazdId); x.naprawy += Number(n.kosztNetto ?? 0); x.ile++; if (n.przebieg) x.km.push(n.przebieg); kat.set(n.kategoria, (kat.get(n.kategoria) ?? 0) + Number(n.kosztNetto ?? 0)); }
  for (const t of terminy.filter((x) => widoczne.has(x.pojazdId))) w(t.pojazdId).terminy += Number(t.koszt ?? 0);
  for (const a of auta) if (a.przebieg && a.przebiegData && a.przebiegData >= od && a.przebiegData <= doD && m.has(a.id)) m.get(a.id)!.km.push(a.przebieg);
  const wiersze = [...m.values()].map((x) => {
    const a = auta.find((p) => p.id === x.id)!;
    const km = x.km.length > 1 ? Math.max(...x.km) - Math.min(...x.km) : 0;
    const razem = x.naprawy + x.terminy;
    return { ...x, a, razem, kmRok: km, naKm: km > 0 ? razem / km : null };
  }).sort((a, b) => b.razem - a.razem);
  const suma = wiersze.reduce((s, x) => s + x.razem, 0);

  return (
    <div className="space-y-4">
      <form className="flex items-end gap-2">
        <div><label className="etykieta" htmlFor="rok">Rok</label><select id="rok" name="rok" defaultValue={rok} className="pole">{[rok - 2, rok - 1, rok, rok + 1].map((r) => <option key={r}>{r}</option>)}</select></div>
        <button className="przycisk-jasny">Pokaż</button>
        <p className="ml-4 text-sm text-zinc-600">Razem {rok}: <b>{zl(suma) || '0 zł'}</b> netto (naprawy + koszty terminów: OC, AC, badania)</p>
      </form>
      {wiersze.length === 0 ? (
        <p className="karta p-6 text-sm text-zinc-500">Brak kosztów w {rok}. Koszty pojawią się po dopisaniu napraw (z kwotą) i terminów (z kosztem) w kartach pojazdów.</p>
      ) : (
        <>
          <div className="grid gap-5 lg:grid-cols-2">
            <Slupki tytul={`Najdroższe pojazdy ${rok}`} dane={wiersze.map((x) => ({ etykieta: `${x.a.nrRej} ${x.a.marka}`, wartosc: Math.round(x.razem), dodatkowo: `${x.ile} napraw` }))} jednostka=" zł" />
            <Slupki tytul="Naprawy według kategorii" dane={[...kat].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ etykieta: nazwaKategorii(k), wartosc: Math.round(v) }))} jednostka=" zł" />
          </div>
          <div className="karta overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-zinc-50 text-left text-xs text-zinc-500"><tr>
                <th className="px-3 py-2">Pojazd</th><th className="px-3 py-2 text-right">Napraw</th><th className="px-3 py-2 text-right">Naprawy</th><th className="px-3 py-2 text-right">Terminy</th>
                <th className="px-3 py-2 text-right">Razem</th><th className="px-3 py-2 text-right">km w roku</th><th className="px-3 py-2 text-right">zł / km</th>
              </tr></thead>
              <tbody>
                {wiersze.map((x) => (
                  <tr key={x.id} className="border-b border-zinc-100">
                    <td className="px-3 py-2"><Link href={`/flota/${x.id}`} className="font-medium text-marka hover:underline">{x.a.nrRej || x.id}</Link> <span className="text-zinc-500">{x.a.marka} {x.a.model} · {x.a.rokProdukcji}</span></td>
                    <td className="px-3 py-2 text-right tabular-nums">{x.ile || ''}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{zl(x.naprawy)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{x.terminy ? zl(x.terminy) : ''}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{zl(x.razem)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{x.kmRok ? x.kmRok.toLocaleString('pl-PL') : ''}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{x.naKm !== null ? x.naKm.toLocaleString('pl-PL', { maximumFractionDigits: 2 }) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-zinc-500">„km w roku” = różnica między najwyższym i najniższym odczytem licznika w roku (z napraw i karty pojazdu). Gdy jest tylko jeden odczyt, wartość jest pusta. Docelowo przebiegi mogą przychodzić automatycznie z telematyki ELTE.</p>
        </>
      )}
    </div>
  );
}

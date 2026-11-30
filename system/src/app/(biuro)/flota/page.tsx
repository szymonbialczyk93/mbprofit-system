import Link from 'next/link';
import { asc, inArray, sql, gte } from 'drizzle-orm';
import { getDb } from '@/db';
import { pojazdy, usterki, naprawy } from '@/db/schema';
import { aktualneTerminy, stanTerminu, statusPojazdu, STATUSY_POJAZDU, POZA_FLOTA, OTWARTE_USTERKI, zl, tylkoDlaAdmina, STATUS_PRYWATNY } from '@/lib/flota';
import { dodajPojazd } from './actions';
import { otwarteWizyty, statusWizyty } from '@/lib/serwis';
import { wymagajBiura } from '@/lib/auth';

export const metadata = { title: 'Flota' };

export default async function Flota(props: PageProps<'/flota'>) {
  const sp = await props.searchParams;
  const q = (typeof sp.q === 'string' ? sp.q : '').toLowerCase();
  const st = typeof sp.status === 'string' ? sp.status : 'flota';
  const rok = new Date().getFullYear();
  const admin = (await wymagajBiura()).rola === 'admin';
  const db = await getDb();
  const [wszystkieAuta, terminy, ust, koszty, wizyty] = await Promise.all([
    db.select().from(pojazdy).orderBy(asc(pojazdy.nrRej)),
    aktualneTerminy(),
    db.select({ id: usterki.pojazdId, n: sql<number>`count(*)::int`, pilne: sql<number>`count(*) filter (where ${usterki.pilne})::int` }).from(usterki).where(inArray(usterki.status, OTWARTE_USTERKI)).groupBy(usterki.pojazdId),
    db.select({ id: naprawy.pojazdId, k: sql<string>`sum(${naprawy.kosztNetto})` }).from(naprawy).where(gte(naprawy.data, `${rok}-01-01`)).groupBy(naprawy.pojazdId),
    otwarteWizyty(),
  ]);
  const wizytaAuta = new Map(wizyty.map((w) => [w.pojazdId, w]));
  // ukryte pojazdy widzi tylko administrator (filtr „ukryte” pokazuje wyłącznie je)
  const auta = wszystkieAuta.filter((a) => admin || !tylkoDlaAdmina(a));
  const widoczne = new Set(auta.map((a) => a.id));
  const gotowe = wizyty.filter((w) => w.status === 'gotowy' && widoczne.has(w.pojazdId));
  const t = (id: string, typ: string) => terminy.find((x) => x.pojazd_id === id && x.typ === typ)?.data_do ?? null;
  const lista = auta.filter((a) => (st === 'ukryte' ? a.ukryty : st === 'sprzedane' ? a.status === 'sprzedany' : st === 'flota' ? !POZA_FLOTA.includes(a.status) : st === 'wszystkie' || a.status === st)
    && (!q || `${a.nrRej} ${a.marka} ${a.model} ${a.id} ${a.vin}`.toLowerCase().includes(q)));
  const wFlocie = auta.filter((a) => !POZA_FLOTA.includes(a.status));
  const naTrasie = wFlocie.filter((a) => a.status === 'aktywny').length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="karta p-4"><p className="text-xs text-zinc-500">We flocie</p><p className="text-2xl font-semibold">{wFlocie.length}</p><p className="text-xs text-zinc-500">{naTrasie} aktywnych</p></div>
        <div className={`karta p-4 ${gotowe.length ? 'border-sky-300 bg-sky-50' : ''}`}><p className="text-xs text-zinc-500">W serwisie / nieczynne</p><p className="text-2xl font-semibold">{wFlocie.filter((a) => ['serwis', 'nieczynny'].includes(a.status)).length}</p>{gotowe.length > 0 && <p className="text-xs font-medium text-sky-800">{gotowe.length} gotowe do odbioru</p>}</div>
        <div className="karta p-4"><p className="text-xs text-zinc-500">Otwarte usterki</p><p className="text-2xl font-semibold">{ust.reduce((a, u) => a + u.n, 0)}</p><p className="text-xs text-rose-700">{ust.reduce((a, u) => a + u.pilne, 0) || ''}{ust.some((u) => u.pilne) && ' pilnych'}</p></div>
        <div className="karta p-4"><p className="text-xs text-zinc-500">Koszty napraw {rok} (netto)</p><p className="text-2xl font-semibold">{zl(koszty.reduce((a, k) => a + Number(k.k ?? 0), 0)) || '0 zł'}</p></div>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <form className="flex flex-wrap items-end gap-2">
          <input name="q" defaultValue={q} className="pole w-64" placeholder="nr rejestracyjny, marka, VIN" aria-label="Szukaj" />
          <select name="status" defaultValue={st} className="pole w-auto" aria-label="Status">
            <option value="flota">we flocie (bez sprzedanych)</option><option value="wszystkie">wszystkie</option>
            {STATUSY_POJAZDU.filter((s) => admin || s.kod !== STATUS_PRYWATNY).map((s) => <option key={s.kod} value={s.kod}>{s.nazwa}</option>)}
            {admin && <option value="ukryte">ukryte (tylko administrator)</option>}
          </select>
          <button className="przycisk-jasny">Pokaż</button>
        </form>
        <details className="ml-auto">
          <summary className="przycisk cursor-pointer list-none">+ Nowy pojazd</summary>
          <form action={dodajPojazd} className="karta absolute right-4 z-10 mt-2 grid w-96 gap-2 p-4 shadow-lg">
            <input name="nr_rej" className="pole" placeholder="Nr rejestracyjny" required aria-label="Nr rejestracyjny" />
            <div className="grid grid-cols-2 gap-2"><input name="marka" className="pole" placeholder="Marka" aria-label="Marka" /><input name="model" className="pole" placeholder="Model" aria-label="Model" /></div>
            <div className="grid grid-cols-2 gap-2">
              <select name="rodzaj" className="pole" aria-label="Rodzaj">{['CIĘŻAROWY', 'OSOBOWY', 'SPECJALNY', 'PRZYCZEPA', 'INNY'].map((r) => <option key={r}>{r}</option>)}</select>
              <select name="firma" className="pole" aria-label="Firma">{['MB', 'MB GROUP', 'MBB'].map((r) => <option key={r}>{r}</option>)}</select>
            </div>
            <button className="przycisk">Dodaj i otwórz kartę</button>
          </form>
        </details>
      </div>

      <div className="karta overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-zinc-50 text-left text-xs text-zinc-500"><tr>
            <th className="px-3 py-2">Nr rej.</th><th className="px-3 py-2">Pojazd</th><th className="px-3 py-2">VIN</th><th className="px-3 py-2">Status</th>
            <th className="px-3 py-2">Badanie techniczne</th><th className="px-3 py-2">OC</th><th className="px-3 py-2">Usterki</th><th className="px-3 py-2 text-right">Naprawy {rok}</th>
          </tr></thead>
          <tbody>
            {lista.map((a) => {
              const bt = t(a.id, 'BT'), oc = t(a.id, 'OC');
              const sb = stanTerminu(bt), so = stanTerminu(oc);
              const u = ust.find((x) => x.id === a.id);
              return (
                <tr key={a.id} className="border-b border-zinc-100 hover:bg-zinc-50">
                  <td className="whitespace-nowrap px-3 py-2 font-medium"><Link href={`/flota/${a.id}`} className="text-marka hover:underline">{a.nrRej || a.id}</Link>{a.ukryty && <span className="ml-1.5 rounded bg-zinc-800 px-1 text-xs font-normal text-white" title="Widoczny tylko dla administratora">ukryty</span>}</td>
                  <td className="px-3 py-2">{a.marka} {a.model}<div className="text-xs text-zinc-500">{[a.rodzaj, a.rokProdukcji, a.firma, a.zadanie].filter(Boolean).join(' · ')}</div></td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-zinc-600">{a.vin || <span className="text-zinc-300">—</span>}</td>
                  <td className="px-3 py-2">{wizytaAuta.get(a.id)
                    ? <><span className={`rounded-full px-2 py-0.5 text-xs ${statusWizyty(wizytaAuta.get(a.id)!.status).kolor}`}>{statusWizyty(wizytaAuta.get(a.id)!.status).nazwa}</span><span className="block text-xs text-zinc-500">{wizytaAuta.get(a.id)!.serwis}</span></>
                    : <span className={`rounded-full px-2 py-0.5 text-xs ${statusPojazdu(a.status).kolor}`}>{statusPojazdu(a.status).nazwa}</span>}</td>
                  <td className="whitespace-nowrap px-3 py-2">{bt ?? '—'}<div className={`text-xs ${sb.kolor}`}>{bt ? sb.tekst : ''}</div></td>
                  <td className="whitespace-nowrap px-3 py-2">{oc ?? <span className="text-zinc-400">—</span>}<div className={`text-xs ${so.kolor}`}>{oc ? so.tekst : ''}</div></td>
                  <td className="px-3 py-2">{u ? <span className={u.pilne ? 'font-semibold text-rose-700' : 'text-amber-700'}>{u.n}{u.pilne ? ' (pilne)' : ''}</span> : ''}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{zl(koszty.find((k) => k.id === a.id)?.k)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-zinc-500">{lista.length} pojazdów. Daty badania i OC pochodzą z najnowszego terminu w karcie pojazdu.</p>
    </div>
  );
}

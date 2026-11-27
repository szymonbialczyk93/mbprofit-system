import Link from 'next/link';
import { aktywniPracownicy, nieobecnosciWOkresie, typNieob, TYPY_NIEOBECNOSCI } from '@/lib/urlopy';
import { zakres, swieto, weekend, dzienTygodnia } from '@/lib/dni-robocze';
import { dzisISO } from '@/lib/zgloszenia';
import { etykietaPracownika } from '@/lib/slowniki';

export const metadata = { title: 'Urlopy — kalendarz' };

const MIES = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];

export default async function Kalendarz(props: PageProps<'/urlopy'>) {
  const sp = await props.searchParams;
  const dzis = dzisISO();
  const m = typeof sp.m === 'string' && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : dzis.slice(0, 7);
  const q = (typeof sp.q === 'string' ? sp.q : '').toLowerCase();
  const tylko = sp.tylko === '1';
  const [y, mm] = m.split('-').map(Number);
  const od = `${m}-01`;
  const doD = new Date(Date.UTC(y, mm, 0)).toISOString().slice(0, 10);
  const dni = [...zakres(od, doD)];
  const przes = (n: number) => { const d = new Date(Date.UTC(y, mm - 1 + n, 1)); return d.toISOString().slice(0, 7); };

  const [ludzie, lista] = await Promise.all([aktywniPracownicy(), nieobecnosciWOkresie(od, doD)]);
  // pracownik → dzień → wpis
  const mapa = new Map<string, Map<string, (typeof lista)[number]>>();
  for (const n of lista) {
    const md = mapa.get(n.pracownikId) ?? new Map();
    for (const d of zakres(n.od > od ? n.od : od, n.do < doD ? n.do : doD)) md.set(d, n);
    mapa.set(n.pracownikId, md);
  }
  const widoczni = ludzie.filter((p) => (!q || `${p.imie} ${p.nazwisko} ${p.pseudonim}`.toLowerCase().includes(q)) && (!tylko || mapa.has(p.id)));
  const nieobecniDnia = (d: string) => ludzie.filter((p) => mapa.get(p.id)?.has(d)).length;
  const dzisNieob = ludzie.filter((p) => mapa.get(p.id)?.has(dzis)).map((p) => ({ p, n: mapa.get(p.id)!.get(dzis)! }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex items-center gap-1">
          <Link href={`/urlopy?m=${przes(-1)}`} className="przycisk-jasny px-3" aria-label="Poprzedni miesiąc">←</Link>
          <span className="w-40 text-center font-medium capitalize">{MIES[mm - 1]} {y}</span>
          <Link href={`/urlopy?m=${przes(1)}`} className="przycisk-jasny px-3" aria-label="Następny miesiąc">→</Link>
          {m !== dzis.slice(0, 7) && <Link href="/urlopy" className="ml-2 text-sm text-marka underline">dziś</Link>}
        </div>
        <form className="ml-auto flex items-end gap-2">
          <input type="hidden" name="m" value={m} />
          <input name="q" defaultValue={q} className="pole w-56" placeholder="szukaj osoby" aria-label="Szukaj osoby" />
          <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="tylko" value="1" defaultChecked={tylko} /> tylko z nieobecnością</label>
          <button className="przycisk-jasny">Pokaż</button>
        </form>
      </div>

      {m === dzis.slice(0, 7) && (
        <section className="karta p-4">
          <h2 className="text-sm font-semibold">Dziś nieobecni: {dzisNieob.length} z {ludzie.length} · dostępnych {ludzie.length - dzisNieob.length}</h2>
          {dzisNieob.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2 text-sm">
              {dzisNieob.map(({ p, n }) => (
                <li key={p.id} className={`rounded-md px-2 py-1 ${typNieob(n.typ).jasny} ${n.status === 'wniosek' ? 'opacity-70' : ''}`}>
                  {p.nazwisko} {p.imie} · {n.typ}{n.status === 'wniosek' && ' (wniosek)'} · do {n.do.slice(8, 10)}.{n.do.slice(5, 7)}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600" aria-label="Legenda">
        {TYPY_NIEOBECNOSCI.map((t) => <span key={t.kod} className="flex items-center gap-1"><span className={`inline-block h-3 w-3 rounded-sm ${t.kolor}`} /> <b>{t.kod}</b> {t.nazwa}</span>)}
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm border border-dashed border-zinc-500" /> wniosek (niezatwierdzony)</span>
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm bg-zinc-200" /> weekend / święto</span>
      </div>

      <div className="karta overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-zinc-200">
              <th className="sticky left-0 z-10 min-w-48 bg-white px-2 py-1 text-left font-medium text-zinc-500">Pracownik</th>
              {dni.map((d) => {
                const wolne = weekend(d) || !!swieto(d);
                return (
                  <th key={d} title={swieto(d) ?? ''} className={`w-7 min-w-7 px-0 py-1 text-center font-normal ${wolne ? 'bg-zinc-100 text-zinc-400' : 'text-zinc-600'} ${d === dzis ? 'outline-2 -outline-offset-2 outline-marka' : ''}`}>
                    <div className="font-medium">{Number(d.slice(8))}</div><div>{dzienTygodnia(d)}</div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {widoczni.map((p) => {
              const md = mapa.get(p.id);
              return (
                <tr key={p.id} className="border-b border-zinc-100 hover:bg-zinc-50">
                  <td className="sticky left-0 z-10 truncate bg-white px-2 py-1 text-sm" title={etykietaPracownika(p)}>{p.nazwisko} {p.imie}{p.pseudonim && <span className="text-zinc-400"> · {p.pseudonim}</span>}</td>
                  {dni.map((d) => {
                    const n = md?.get(d);
                    const wolne = weekend(d) || !!swieto(d);
                    if (!n) return <td key={d} className={wolne ? 'bg-zinc-100' : ''} />;
                    const t = typNieob(n.typ);
                    return (
                      <td key={d} className={`p-0.5 ${wolne ? 'bg-zinc-100' : ''}`} title={`${p.nazwisko} ${p.imie}: ${t.nazwa}${n.status === 'wniosek' ? ' — WNIOSEK' : ''}, ${n.od} – ${n.do}${n.uwagi ? ` · ${n.uwagi}` : ''}`}>
                        <div className={`flex h-5 items-center justify-center rounded-sm text-[10px] font-semibold ${n.status === 'wniosek' ? `border border-dashed border-zinc-500 ${t.jasny}` : `${t.kolor} text-white`} ${wolne ? 'opacity-40' : ''}`}>{n.typ}</div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {!widoczni.length && <tr><td colSpan={dni.length + 1} className="px-3 py-8 text-center text-sm text-zinc-500">Brak osób dla wybranych filtrów.</td></tr>}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-zinc-200 bg-zinc-50">
              <th className="sticky left-0 z-10 bg-zinc-50 px-2 py-1 text-left font-medium text-zinc-600">Nieobecni</th>
              {dni.map((d) => { const n = nieobecniDnia(d); return <td key={d} className={`text-center tabular-nums ${n ? 'font-semibold text-rose-700' : 'text-zinc-300'}`}>{n || '·'}</td>; })}
            </tr>
            <tr className="bg-zinc-50">
              <th className="sticky left-0 z-10 bg-zinc-50 px-2 py-1 text-left font-medium text-zinc-600">Dostępni</th>
              {dni.map((d) => <td key={d} className="text-center tabular-nums text-zinc-700">{weekend(d) || swieto(d) ? '' : ludzie.length - nieobecniDnia(d)}</td>)}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-xs text-zinc-500">„Dostępni” = aktywni pracownicy ({ludzie.length}) minus nieobecni (wnioski i zatwierdzone). Najedź na komórkę, aby zobaczyć szczegóły.</p>
    </div>
  );
}

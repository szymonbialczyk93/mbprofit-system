import Link from 'next/link';
import { and, gte, lte } from 'drizzle-orm';
import { getDb } from '@/db';
import { rozpiskaPozycje } from '@/db/schema';
import { aktywniPracownicy, nieobecnosciWOkresie, typNieob } from '@/lib/urlopy';
import { zakres, weekend, swieto, dzienTygodnia } from '@/lib/dni-robocze';
import { pobierzSekcje } from '@/lib/rozpiska';
import { dzisISO } from '@/lib/zgloszenia';

export const metadata = { title: 'Historia obecności' };
const MIES = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];

export default async function Obecnosci(props: PageProps<'/rozpiska/obecnosci'>) {
  const sp = await props.searchParams;
  const sekcje = await pobierzSekcje();
  const m = typeof sp.m === 'string' && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : dzisISO().slice(0, 7);
  const [y, mm] = m.split('-').map(Number);
  const od = `${m}-01`, doD = new Date(Date.UTC(y, mm, 0)).toISOString().slice(0, 10);
  const dni = [...zakres(od, doD)];
  const przes = (n: number) => new Date(Date.UTC(y, mm - 1 + n, 1)).toISOString().slice(0, 7);
  const db = await getDb();
  const [ludzie, poz, nieob] = await Promise.all([
    aktywniPracownicy(),
    db.select().from(rozpiskaPozycje).where(and(gte(rozpiskaPozycje.data, od), lte(rozpiskaPozycje.data, doD))),
    nieobecnosciWOkresie(od, doD),
  ]);
  // pracownik → dzień → kod sekcji (praca) lub nieobecności
  const praca = new Map<string, Map<string, string>>();
  for (const p of poz) for (const id of [p.kierowcaId, p.pomocnik1Id, p.pomocnik2Id, p.pomocnik3Id]) if (id) {
    const md = praca.get(id) ?? new Map(); md.set(p.data, p.sekcja); praca.set(id, md);
  }
  const brak = new Map<string, Map<string, string>>();
  for (const n of nieob) if (n.status === 'zatwierdzony' || ['L4', 'X'].includes(n.typ)) {
    const md = brak.get(n.pracownikId) ?? new Map();
    for (const d of zakres(n.od > od ? n.od : od, n.do < doD ? n.do : doD)) md.set(d, n.typ);
    brak.set(n.pracownikId, md);
  }
  const dniZRozpiska = new Set(poz.map((p) => p.data));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/rozpiska" className="text-sm text-zinc-500 hover:underline">← Rozpiska</Link>
        <h1 className="text-xl font-semibold">Historia obecności</h1>
        <div className="flex items-center gap-1">
          <Link href={`/rozpiska/obecnosci?m=${przes(-1)}`} className="przycisk-jasny px-3" aria-label="Poprzedni miesiąc">←</Link>
          <span className="w-36 text-center font-medium capitalize">{MIES[mm - 1]} {y}</span>
          <Link href={`/rozpiska/obecnosci?m=${przes(1)}`} className="przycisk-jasny px-3" aria-label="Następny miesiąc">→</Link>
        </div>
      </div>
      <p className="text-xs text-zinc-600">Kody pracy: {sekcje.map((s) => `${s.kod} ${s.nazwa}`).join(' · ')}. Nieobecności (kolor): U, UZ, L4, X, UB, O. Dni bez rozpiski są szare. Liczone automatycznie z rozpisek i modułu urlopów.</p>
      <div className="karta overflow-x-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead><tr className="border-b border-zinc-200">
            <th className="sticky left-0 z-10 min-w-44 bg-white px-2 py-1 text-left font-medium text-zinc-500">Pracownik</th>
            {dni.map((d) => <th key={d} title={swieto(d) ?? ''} className={`w-7 min-w-7 py-1 text-center font-normal ${weekend(d) || swieto(d) ? 'bg-zinc-100 text-zinc-400' : 'text-zinc-600'}`}><div className="font-medium">{Number(d.slice(8))}</div><div>{dzienTygodnia(d)}</div></th>)}
            <th className="px-2 text-right font-medium text-zinc-500">Praca</th><th className="px-2 text-right font-medium text-zinc-500">Nieob.</th>
          </tr></thead>
          <tbody>
            {ludzie.map((p) => {
              let ilePraca = 0, ileBrak = 0;
              const komorki = dni.map((d) => {
                const b = brak.get(p.id)?.get(d);
                const w = praca.get(p.id)?.get(d);
                if (w) ilePraca++;
                if (b && !weekend(d) && !swieto(d)) ileBrak++;
                if (b) return <td key={d} className="p-0.5" title={typNieob(b).nazwa}><div className={`rounded-sm text-center font-semibold text-white ${typNieob(b).kolor}`}>{b}</div></td>;
                if (w) return <td key={d} className="p-0.5 text-center font-medium text-zinc-800" title={sekcje.find((s) => s.kod === w)?.nazwa}>{w}</td>;
                return <td key={d} className={weekend(d) || swieto(d) || !dniZRozpiska.has(d) ? 'bg-zinc-50' : ''} />;
              });
              return (
                <tr key={p.id} className="border-b border-zinc-100 hover:bg-zinc-50">
                  <td className="sticky left-0 z-10 truncate bg-white px-2 py-0.5 text-xs">{p.nazwisko} {p.imie}{p.pseudonim && <span className="text-zinc-400"> · {p.pseudonim}</span>}</td>
                  {komorki}
                  <td className="px-2 text-right tabular-nums">{ilePraca || ''}</td><td className="px-2 text-right tabular-nums text-rose-700">{ileBrak || ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

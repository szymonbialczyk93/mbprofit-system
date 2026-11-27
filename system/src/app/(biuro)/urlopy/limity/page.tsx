import { and, eq, inArray, lte, gte } from 'drizzle-orm';
import { getDb } from '@/db';
import { nieobecnosci, limityUrlopow, pracownicy } from '@/db/schema';
import { TYPY_Z_LIMITU, AKTYWNE_STATUSY, MAX_NA_ZADANIE } from '@/lib/urlopy';
import { dniRoboczeWRoku } from '@/lib/dni-robocze';
import { wymagajBiura } from '@/lib/auth';
import { zapiszLimit, ustawDomyslnyLimit } from '../actions';

export const metadata = { title: 'Urlopy — limity' };

export default async function Limity(props: PageProps<'/urlopy/limity'>) {
  const u = await wymagajBiura();
  const sp = await props.searchParams;
  const rok = Number(typeof sp.rok === 'string' ? sp.rok : '') || new Date().getFullYear();
  const db = await getDb();
  const [ludzie, limity, wpisy] = await Promise.all([
    db.select().from(pracownicy).where(inArray(pracownicy.status, ['aktywny', 'do_wyjasnienia'])).orderBy(pracownicy.nazwisko),
    db.select().from(limityUrlopow).where(eq(limityUrlopow.rok, rok)),
    db.select().from(nieobecnosci).where(and(inArray(nieobecnosci.typ, TYPY_Z_LIMITU), inArray(nieobecnosci.status, AKTYWNE_STATUSY), lte(nieobecnosci.od, `${rok}-12-31`), gte(nieobecnosci.do, `${rok}-01-01`))),
  ]);
  const lim = new Map(limity.map((l) => [l.pracownikId, l]));
  const sumy = new Map<string, { wyk: number; plan: number; uz: number }>();
  for (const n of wpisy) {
    const s = sumy.get(n.pracownikId) ?? { wyk: 0, plan: 0, uz: 0 };
    const d = dniRoboczeWRoku(n.od, n.do, rok);
    if (n.status === 'zatwierdzony') s.wyk += d; else s.plan += d;
    if (n.typ === 'UZ') s.uz += d;
    sumy.set(n.pracownikId, s);
  }
  const bezLimitu = ludzie.filter((p) => !lim.has(p.id) && p.status === 'aktywny' && p.umowa === 'UOP').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <form className="flex items-end gap-2">
          <div><label className="etykieta" htmlFor="rok">Rok</label>
            <select id="rok" name="rok" className="pole" defaultValue={rok}>{[rok - 1, rok, rok + 1].map((r) => <option key={r}>{r}</option>)}</select>
          </div>
          <button className="przycisk-jasny">Pokaż</button>
        </form>
        {u.rola === 'admin' && bezLimitu > 0 && (
          <form action={ustawDomyslnyLimit} className="ml-auto flex items-end gap-2 rounded-md bg-amber-50 p-2 text-sm">
            <input type="hidden" name="rok" value={rok} />
            <span className="self-center text-amber-900">{bezLimitu} pracowników na umowę o pracę bez limitu na {rok}. Ustaw im:</span>
            <select name="dni" className="pole w-auto" aria-label="Domyślny wymiar"><option value="26">26 dni</option><option value="20">20 dni</option></select>
            <button className="przycisk-jasny">Ustaw</button>
          </form>
        )}
      </div>
      <p className="text-sm text-zinc-600">Wymiar urlopu i dni zaległe wpisują kadry (wartości z enova). Saldo liczy się z wpisów U i UZ w dniach roboczych (pn–pt bez świąt). Osoby na zleceniu (ZLEC) zwykle nie mają ustawowego urlopu — limit można zostawić pusty.</p>
      <div className="karta overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-zinc-50 text-left text-xs text-zinc-500">
            <tr><th className="px-3 py-2">Pracownik</th><th className="px-3 py-2">Umowa</th><th className="px-3 py-2">Wymiar / zaległy</th><th className="px-3 py-2 text-right">Wykorzystane</th><th className="px-3 py-2 text-right">Zaplanowane (wnioski)</th><th className="px-3 py-2 text-right">Na żądanie</th><th className="px-3 py-2 text-right">Pozostało</th></tr>
          </thead>
          <tbody>
            {ludzie.map((p) => {
              const l = lim.get(p.id);
              const s = sumy.get(p.id) ?? { wyk: 0, plan: 0, uz: 0 };
              const zostalo = l ? l.przysluguje + l.zalegle - s.wyk - s.plan : null;
              return (
                <tr key={p.id} className="border-b border-zinc-100">
                  <td className="px-3 py-1.5">{p.nazwisko} {p.imie}{p.pseudonim && <span className="text-zinc-400"> · {p.pseudonim}</span>}</td>
                  <td className="px-3 py-1.5 text-xs text-zinc-500">{p.umowa}</td>
                  <td className="px-3 py-1.5">
                    <form action={zapiszLimit} className="flex items-center gap-1">
                      <input type="hidden" name="pracownik" value={p.id} /><input type="hidden" name="rok" value={rok} />
                      <input name="przysluguje" type="number" min={0} max={40} defaultValue={l?.przysluguje ?? ''} className="pole w-16 py-1" aria-label="Wymiar" placeholder="—" />
                      <span className="text-zinc-400">+</span>
                      <input name="zalegle" type="number" min={0} max={60} defaultValue={l?.zalegle ?? ''} className="pole w-16 py-1" aria-label="Zaległy" placeholder="0" />
                      <button className="text-xs text-marka underline">zapisz</button>
                    </form>
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{s.wyk || ''}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-amber-700">{s.plan || ''}</td>
                  <td className={`px-3 py-1.5 text-right tabular-nums ${s.uz > MAX_NA_ZADANIE ? 'font-semibold text-rose-700' : ''}`}>{s.uz ? `${s.uz}/${MAX_NA_ZADANIE}` : ''}</td>
                  <td className={`px-3 py-1.5 text-right font-semibold tabular-nums ${zostalo !== null && zostalo < 0 ? 'text-rose-700' : ''}`}>{zostalo ?? <span className="font-normal text-zinc-400">—</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

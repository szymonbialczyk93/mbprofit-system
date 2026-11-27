import { desc, eq, ne, asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { nieobecnosci, pracownicy } from '@/db/schema';
import { saldo, typNieob, STATUS_NIEOB } from '@/lib/urlopy';
import { fmtData, fmtDataCzas } from '@/lib/zgloszenia';
import { dniTekst } from '@/lib/dni-robocze';
import { decyzja } from '../actions';

export const metadata = { title: 'Urlopy — wnioski' };

const Okres = ({ od, doD, dni }: { od: string; doD: string; dni: number }) => (
  <span>{fmtData(od)}{od !== doD && <> – {fmtData(doD)}</>} <span className="text-zinc-500">({dniTekst(dni)})</span></span>
);

export default async function Wnioski() {
  const db = await getDb();
  const kol = { n: nieobecnosci, imie: pracownicy.imie, nazwisko: pracownicy.nazwisko, pseudonim: pracownicy.pseudonim };
  const [oczekujace, ostatnie] = await Promise.all([
    db.select(kol).from(nieobecnosci).innerJoin(pracownicy, eq(pracownicy.id, nieobecnosci.pracownikId)).where(eq(nieobecnosci.status, 'wniosek')).orderBy(asc(nieobecnosci.od)),
    db.select(kol).from(nieobecnosci).innerJoin(pracownicy, eq(pracownicy.id, nieobecnosci.pracownikId)).where(ne(nieobecnosci.status, 'wniosek')).orderBy(desc(nieobecnosci.utworzono)).limit(40),
  ]);
  const salda = await Promise.all(oczekujace.map((w) => saldo(w.n.pracownikId, Number(w.n.od.slice(0, 4)))));

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Do decyzji ({oczekujace.length})</h2>
        {oczekujace.map((w, i) => {
          const t = typNieob(w.n.typ);
          const s = salda[i];
          return (
            <div key={w.n.id} className="karta flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-56 flex-1">
                <p className="font-medium">{w.nazwisko} {w.imie}{w.pseudonim && <span className="font-normal text-zinc-500"> · {w.pseudonim}</span>}</p>
                <p className="text-sm"><span className={`mr-2 rounded px-1.5 py-0.5 text-xs font-medium ${t.jasny}`}>{t.kod}</span>{t.nazwa} · <Okres od={w.n.od} doD={w.n.do} dni={w.n.dni} /></p>
                {w.n.uwagi && <p className="text-sm text-zinc-600">„{w.n.uwagi}”</p>}
                <p className="text-xs text-zinc-500">
                  złożył(a): {w.n.zrodlo === 'kierowca' ? 'pracownik z telefonu' : w.n.zrodlo === 'import' ? 'import z TeamUp' : w.n.utworzyl}, {fmtDataCzas(w.n.utworzono)}
                  {t.zLimitu && <> · saldo {s.rok}: {s.pozostalo === null ? <b className="text-amber-700">brak wpisanego limitu</b> : <b className={s.pozostalo < 0 ? 'text-rose-700' : ''}>zostanie {s.pozostalo} dni</b>}{w.n.typ === 'UZ' && ` · na żądanie ${s.naZadanie}/4`}</>}
                </p>
              </div>
              <form action={decyzja} className="flex gap-2">
                <input type="hidden" name="id" value={w.n.id} />
                <button name="decyzja" value="zatwierdzony" className="przycisk">Zatwierdź</button>
                <button name="decyzja" value="odrzucony" className="przycisk-jasny text-rose-700">Odrzuć</button>
              </form>
            </div>
          );
        })}
        {!oczekujace.length && <p className="karta p-6 text-center text-sm text-zinc-500">Brak wniosków do decyzji.</p>}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold">Ostatnie decyzje i wpisy</h2>
        <div className="karta overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-zinc-50 text-left text-xs text-zinc-500"><tr><th className="px-3 py-2">Pracownik</th><th className="px-3 py-2">Rodzaj</th><th className="px-3 py-2">Okres</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Kto</th><th className="px-3 py-2" /></tr></thead>
            <tbody>
              {ostatnie.map((w) => (
                <tr key={w.n.id} className="border-b border-zinc-100">
                  <td className="px-3 py-2">{w.nazwisko} {w.imie}</td>
                  <td className="px-3 py-2">{w.n.typ}</td>
                  <td className="px-3 py-2"><Okres od={w.n.od} doD={w.n.do} dni={w.n.dni} /></td>
                  <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_NIEOB[w.n.status]?.kolor}`}>{STATUS_NIEOB[w.n.status]?.nazwa}</span></td>
                  <td className="px-3 py-2 text-xs text-zinc-500">{w.n.zdecydowal || w.n.utworzyl || w.n.zrodlo}</td>
                  <td className="px-3 py-2 text-right">
                    {w.n.status === 'zatwierdzony' && (
                      <form action={decyzja}><input type="hidden" name="id" value={w.n.id} /><button name="decyzja" value="anulowany" className="text-xs text-rose-600 underline">anuluj</button></form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

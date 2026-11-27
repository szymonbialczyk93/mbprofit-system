import Link from 'next/link';
import { and, eq, gte, desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { nieobecnosci } from '@/db/schema';
import { wymagajKierowcy } from '@/lib/auth';
import { saldo, typNieob, STATUS_NIEOB } from '@/lib/urlopy';
import { fmtData, dzisISO } from '@/lib/zgloszenia';
import { WniosekKierowcy } from './formularz';
import { anulujWniosek } from './actions';

export const metadata = { title: 'Mój urlop' };

export default async function UrlopKierowcy() {
  const k = await wymagajKierowcy();
  const dzis = dzisISO();
  const rok = Number(dzis.slice(0, 4));
  const db = await getDb();
  const [s, lista] = await Promise.all([
    saldo(k.id, rok),
    db.select().from(nieobecnosci).where(and(eq(nieobecnosci.pracownikId, k.id), gte(nieobecnosci.do, `${rok - 1}-12-01`))).orderBy(desc(nieobecnosci.od)).limit(30),
  ]);
  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 p-4 pb-16">
      <Link href="/kierowca" className="inline-block py-1 text-sm text-zinc-600">← Moje zgłoszenia</Link>
      <h1 className="text-lg font-semibold">Mój urlop {rok}</h1>
      <section className="grid grid-cols-3 gap-2 text-center">
        <div className="karta p-3"><p className="text-xs text-zinc-500">Pozostało</p><p className="text-2xl font-semibold tabular-nums">{s.pozostalo ?? '—'}</p></div>
        <div className="karta p-3"><p className="text-xs text-zinc-500">Wykorzystane</p><p className="text-2xl font-semibold tabular-nums">{s.wykorzystane}</p></div>
        <div className="karta p-3"><p className="text-xs text-zinc-500">Czeka na decyzję</p><p className="text-2xl font-semibold tabular-nums">{s.zaplanowane}</p></div>
      </section>
      {s.przysluguje === null && <p className="text-xs text-zinc-500">Biuro nie wpisało jeszcze Twojego wymiaru urlopu — saldo pokaże się po uzupełnieniu.</p>}

      <WniosekKierowcy dzis={dzis} />

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-zinc-600">Moje wnioski i nieobecności</h2>
        {lista.map((n) => (
          <div key={n.id} className="karta flex items-center gap-3 p-3 text-sm">
            <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${typNieob(n.typ).jasny}`}>{n.typ}</span>
            <div className="flex-1">
              <p>{fmtData(n.od)}{n.od !== n.do && ` – ${fmtData(n.do)}`} <span className="text-zinc-500">({n.dni} dn.)</span></p>
              <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_NIEOB[n.status]?.kolor}`}>{STATUS_NIEOB[n.status]?.nazwa}</span>
            </div>
            {n.status === 'wniosek' && <form action={anulujWniosek}><input type="hidden" name="id" value={n.id} /><button className="text-xs text-rose-600 underline">anuluj</button></form>}
          </div>
        ))}
        {!lista.length && <p className="karta p-4 text-center text-sm text-zinc-500">Brak wpisów.</p>}
      </section>
    </main>
  );
}

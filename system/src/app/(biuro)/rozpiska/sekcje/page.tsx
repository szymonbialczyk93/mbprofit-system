import Link from 'next/link';
import { sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { rozpiskaPozycje } from '@/db/schema';
import { pobierzSekcje } from '@/lib/rozpiska';
import { FormSekcja, FormNowaSekcja } from '../sekcje-formularze';
import { przesunSekcje, usunSekcje } from '../sekcje-actions';

export const metadata = { title: 'Rozpiska — sekcje' };

export default async function Sekcje() {
  const db = await getDb();
  const [sekcje, uzycie] = await Promise.all([
    pobierzSekcje(),
    db.select({ sekcja: rozpiskaPozycje.sekcja, n: sql<number>`count(*)::int` }).from(rozpiskaPozycje).groupBy(rozpiskaPozycje.sekcja),
  ]);
  const ile = (kod: string) => uzycie.find((u) => u.sekcja === kod)?.n ?? 0;
  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex items-center gap-3">
        <Link href="/rozpiska" className="text-sm text-zinc-500 hover:underline">← Rozpiska</Link>
        <h1 className="text-xl font-semibold">Sekcje rozpiski</h1>
      </div>
      <p className="text-sm text-zinc-600">Sekcje to bloki rozpiski (Pojemniki, Śmieciarki, Niepołomice…). Zmiana nazwy, np. <i>Kłaj → Wieliczka</i>, obowiązuje także w historii, bo wiersze zapamiętują <b>kod</b> sekcji. Sekcję, której już nie używacie, wyłącz — zniknie z nowych rozpisek, a historia zostanie. Usunąć można tylko sekcję bez żadnych wpisów.</p>
      <FormNowaSekcja />
      <ul className="karta divide-y divide-zinc-100">
        {sekcje.map((s, i) => (
          <li key={s.kod} className={`flex flex-wrap items-center gap-3 px-4 py-2.5 ${s.aktywna ? '' : 'bg-zinc-50 text-zinc-500'}`}>
            <span className="w-14 font-mono text-xs text-zinc-500" title="Kod sekcji (stały)">{s.kod}</span>
            <div className="flex-1"><FormSekcja s={s} /></div>
            <span className="text-xs text-zinc-400" title="Wierszy we wszystkich rozpiskach">{ile(s.kod)} wierszy</span>
            <form action={przesunSekcje} className="flex gap-0.5 text-zinc-400">
              <input type="hidden" name="kod" value={s.kod} />
              <button name="kierunek" value="gora" disabled={i === 0} aria-label="W górę" className="px-1 hover:text-zinc-800 disabled:opacity-30">↑</button>
              <button name="kierunek" value="dol" disabled={i === sekcje.length - 1} aria-label="W dół" className="px-1 hover:text-zinc-800 disabled:opacity-30">↓</button>
            </form>
            {ile(s.kod) === 0 && <form action={usunSekcje}><input type="hidden" name="kod" value={s.kod} /><button className="text-xs text-zinc-400 hover:text-rose-600" aria-label="Usuń sekcję" title="Usuń (tylko nieużywana)">✕</button></form>}
          </li>
        ))}
      </ul>
    </div>
  );
}

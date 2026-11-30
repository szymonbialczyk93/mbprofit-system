import Link from 'next/link';
import { notFound } from 'next/navigation';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { pracownicy, pracownicyTerminy } from '@/db/schema';
import { stanTerminu } from '@/lib/flota';
import { TYPY_DOKUMENTOW, nazwaDokumentu } from '@/lib/dokumenty-kierowcow';
import { fmtData } from '@/lib/zgloszenia';
import { FormPrawoJazdy, FormDokumentKierowcy } from '../../dokumenty-formularze';
import { usunDokumentKierowcy } from '../../dokumenty-actions';

export const metadata = { title: 'Dokumenty kierowcy' };

export default async function DokumentyKierowcy(props: PageProps<'/slowniki/pracownik/[id]'>) {
  const { id } = await props.params;
  const db = await getDb();
  const [p] = await db.select().from(pracownicy).where(eq(pracownicy.id, id));
  if (!p) notFound();
  const terminy = await db.select().from(pracownicyTerminy).where(eq(pracownicyTerminy.pracownikId, id)).orderBy(desc(pracownicyTerminy.dataDo));
  const aktualny = new Map<string, (typeof terminy)[number]>();
  for (const t of terminy) if (!aktualny.has(t.typ)) aktualny.set(t.typ, t);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/slowniki?tab=dokumenty" className="text-sm text-zinc-500 hover:underline">← Dokumenty kierowców</Link>
        <h1 className="text-2xl font-semibold">{p.nazwisko} {p.imie}</h1>
        <span className="text-zinc-500">{[p.id, p.pseudonim, p.stanowisko, p.status !== 'aktywny' && p.status].filter(Boolean).join(' · ')}</span>
      </div>

      <section className="karta p-5"><FormPrawoJazdy id={p.id} nr={p.nrPrawaJazdy} kategorie={p.kategoriePj} /></section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {TYPY_DOKUMENTOW.filter((t) => t.kod !== 'INNE').map((t) => {
          const a = aktualny.get(t.kod);
          const st = stanTerminu(a?.dataDo ?? null);
          return (
            <div key={t.kod} className={`karta p-3 ${st.kod === 'po' ? 'border-rose-300 bg-rose-50' : st.kod === 'wkrotce' ? 'border-amber-300 bg-amber-50' : ''}`}>
              <p className="text-xs text-zinc-500">{t.nazwa}</p>
              <p className="font-semibold">{a ? fmtData(a.dataDo) : <span className="font-normal text-zinc-400">—</span>}</p>
              {a && <p className={`text-xs ${st.kolor}`}>{st.tekst}</p>}
            </div>
          );
        })}
      </div>

      <section className="karta space-y-4 p-5">
        <h2 className="text-sm font-semibold">Terminy dokumentów (historia)</h2>
        <FormDokumentKierowcy id={p.id} />
        <ul className="divide-y divide-zinc-100 text-sm">
          {terminy.map((t) => (
            <li key={t.id} className="flex items-start gap-2 py-1.5">
              <span className="w-64 shrink-0 text-zinc-600">{nazwaDokumentu(t.typ)}</span>
              <span className="flex-1">do <b>{fmtData(t.dataDo)}</b>{t.numer && ` · ${t.numer}`}{t.uwagi && <span className="block text-xs text-zinc-500">{t.uwagi}</span>}<span className="block text-xs text-zinc-400">dodał(a) {t.utworzyl}</span></span>
              <form action={usunDokumentKierowcy}><input type="hidden" name="id" value={t.id} /><button className="text-xs text-zinc-400 hover:text-rose-600" aria-label="Usuń termin">✕</button></form>
            </li>
          ))}
          {!terminy.length && <li className="py-2 text-zinc-500">Brak wpisanych dokumentów. Rozpiska blokuje kierowcę dopiero z przeterminowanym prawem jazdy, badaniami, kodem 95 lub kartą kierowcy.</li>}
        </ul>
      </section>
    </div>
  );
}

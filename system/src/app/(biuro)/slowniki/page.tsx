import Link from 'next/link';
import { asc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { pracownicy, slownik, brygadyMpo } from '@/db/schema';
import { statusPozwalaNaLogowanie } from '@/lib/pracownicy';
import { kierowcyZPowiadomieniami } from '@/lib/push';
import { aktualneDokumenty } from '@/lib/dokumenty';
import { stanTerminu } from '@/lib/flota';
import { TYPY_DOKUMENTOW } from '@/lib/dokumenty-kierowcow';
import { fmtData } from '@/lib/zgloszenia';
import { zapiszPozycje, usunPozycje } from './actions';
import { NowyPracownik, DanePracownika, PinPracownika } from './formularze';

export const metadata = { title: 'Słowniki' };

const ZAKLADKI = [
  { kod: 'pracownicy', nazwa: 'Pracownicy i PIN-y' }, { kod: 'dokumenty', nazwa: 'Dokumenty kierowców' }, { kod: 'brygady', nazwa: 'Brygady MPO' }, { kod: 'inne', nazwa: 'Kategorie, sektory, powody…' },
];
const TYPY: Record<string, string> = { kategoria: 'Kategorie zgłoszeń', powod: 'Powody niezrealizowania', sektor: 'Sektory', typ_deklaracji: 'Typy deklaracji', zrodlo: 'Źródła zgłoszeń', dyspozytor: 'Dyspozytorzy (inicjały)', rodzaj: 'Rodzaje zgłoszeń' };

export default async function Slowniki(props: PageProps<'/slowniki'>) {
  const sp = await props.searchParams;
  const tab = (typeof sp.tab === 'string' && sp.tab) || 'pracownicy';
  const q = (typeof sp.q === 'string' ? sp.q : '').toLowerCase();
  const db = await getDb();

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Słowniki</h1>
      <nav className="flex flex-wrap gap-1 border-b border-zinc-200">
        {ZAKLADKI.map((z) => (
          <Link key={z.kod} href={`/slowniki?tab=${z.kod}`} className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === z.kod ? 'border-marka font-medium text-marka' : 'border-transparent text-zinc-600 hover:text-zinc-900'}`}>{z.nazwa}</Link>
        ))}
      </nav>
      {tab === 'pracownicy' && <Pracownicy q={q} push={await kierowcyZPowiadomieniami()} lista={await db.select().from(pracownicy).orderBy(asc(pracownicy.status), asc(pracownicy.nazwisko))} />}
      {tab === 'dokumenty' && <Dokumenty q={q} wszyscy={sp.wszyscy === 'tak'} lista={await db.select().from(pracownicy).orderBy(asc(pracownicy.nazwisko))} dokumenty={await aktualneDokumenty()} />}
      {tab === 'brygady' && <Brygady lista={await db.select().from(brygadyMpo).orderBy(asc(brygadyMpo.grupa))} />}
      {tab === 'inne' && <Inne lista={await db.select().from(slownik).where(eq(slownik.aktywny, true)).orderBy(asc(slownik.typ), asc(slownik.kolejnosc))} />}
    </div>
  );
}

function Szukaj({ tab, q, placeholder }: { tab: string; q: string; placeholder: string }) {
  return (
    <form className="flex gap-2"><input type="hidden" name="tab" value={tab} />
      <input name="q" defaultValue={q} className="pole max-w-sm" placeholder={placeholder} /><button className="przycisk-jasny">Szukaj</button>
    </form>
  );
}

function Pracownicy({ lista, q, push }: { lista: (typeof pracownicy.$inferSelect)[]; q: string; push: Set<string> }) {
  const wynik = lista.filter((p) => !q || `${p.imie} ${p.nazwisko} ${p.pseudonim} ${p.id}`.toLowerCase().includes(q));
  const zPinem = lista.filter((p) => p.pinHash && statusPozwalaNaLogowanie(p.status)).length;
  return (
    <div className="space-y-3">
      <NowyPracownik />
      <p className="text-sm text-zinc-600">PIN (4–8 cyfr) pozwala kierowcy zalogować się w telefonie pod adresem <b>/kierowca</b>. PIN ma obecnie <b>{zPinem}</b> osób, powiadomienia o zgłoszeniach (🔔) włączyło <b>{push.size}</b>. Przekaż PIN osobiście lub SMS-em.</p>
      <p className="text-xs text-zinc-500">Status „zwolniony” lub „wyrejestrowany” usuwa PIN i wylogowuje wszystkie sesje kierowcy. Zmiana PIN-u również wylogowuje dotychczasowe sesje.</p>
      <Szukaj tab="pracownicy" q={q} placeholder="nazwisko, imię, pseudonim" />
      <div className="karta overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-zinc-50 text-left text-xs text-zinc-500"><tr>
            <th className="px-3 py-2">ID</th><th className="px-3 py-2">Pracownik</th><th className="px-3 py-2">Firma / umowa / stanowisko</th>
            <th className="px-3 py-2">Pseudonim, telefon, status</th><th className="px-3 py-2">PIN do aplikacji</th>
          </tr></thead>
          <tbody>
            {wynik.map((p) => (
              <tr key={p.id} className={`border-b border-zinc-100 align-top ${p.status !== 'aktywny' ? 'text-zinc-500' : ''}`}>
                <td className="px-3 py-2 font-mono text-xs">{p.id}</td>
                <td className="px-3 py-2 font-medium"><Link href={`/slowniki/pracownik/${p.id}`} className="hover:text-marka hover:underline" title="Prawo jazdy i terminy dokumentów">{p.nazwisko} {p.imie}</Link></td>
                <td className="px-3 py-2 text-xs">{[p.firma, p.umowa, p.stanowisko].filter(Boolean).join(' · ')}</td>
                <td className="px-3 py-2">
                  <DanePracownika p={{ id: p.id, pseudonim: p.pseudonim, telefon: p.telefon, status: p.status }} />
                </td>
                <td className="px-3 py-2">
                  <PinPracownika id={p.id} status={p.status} maPin={!!p.pinHash} />
                  {push.has(p.id) && <span className="mt-1 block text-xs text-emerald-700" title="Kierowca dostaje powiadomienia push o nowych zgłoszeniach">🔔 powiadomienia włączone</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Brygady({ lista }: { lista: (typeof brygadyMpo.$inferSelect)[] }) {
  const grupy = Object.entries(lista.reduce<Record<string, string[]>>((a, b) => ((a[b.grupa] ??= []).push(b.kod), a), {}))
    .sort((a, b) => b[1].length - a[1].length);
  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-600">Kody brygad MPO z dziennika zgłoszeń ({lista.length}). Nowy kod wpisany w zgłoszeniu nie musi być na liście — lista służy do podpowiedzi.</p>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {grupy.map(([g, kody]) => (
          <div key={g} className="karta p-4"><h2 className="mb-2 text-sm font-semibold">Grupa {g} <span className="font-normal text-zinc-500">({kody.length})</span></h2>
            <p className="text-sm leading-6 text-zinc-700">{kody.sort((a, b) => parseInt(a) - parseInt(b)).join(', ')}</p></div>
        ))}
      </div>
    </div>
  );
}

function Inne({ lista }: { lista: (typeof slownik.$inferSelect)[] }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {Object.entries(TYPY).map(([typ, tytul]) => (
        <section key={typ} className="karta p-4">
          <h2 className="mb-2 text-sm font-semibold">{tytul}</h2>
          <ul className="divide-y divide-zinc-100 text-sm">
            {lista.filter((p) => p.typ === typ).map((p) => (
              <li key={p.kod} className="flex items-center gap-2 py-1.5">
                <form action={zapiszPozycje} className="flex flex-1 items-center gap-2">
                  <input type="hidden" name="typ" value={typ} /><input type="hidden" name="kod" value={p.kod} />
                  <code className="w-40 truncate text-xs text-zinc-500" title={p.kod}>{p.kod}</code>
                  <input name="nazwa" defaultValue={p.nazwa} className="pole flex-1 py-1" aria-label={`Nazwa ${p.kod}`} />
                  <button className="text-xs text-marka underline">zapisz</button>
                </form>
                <form action={usunPozycje}><input type="hidden" name="typ" value={typ} /><input type="hidden" name="kod" value={p.kod} /><button className="text-xs text-rose-600 underline">ukryj</button></form>
              </li>
            ))}
          </ul>
          <form action={zapiszPozycje} className="mt-2 flex gap-2">
            <input type="hidden" name="typ" value={typ} />
            <input name="kod" className="pole w-32 py-1" placeholder="kod" required aria-label="Nowy kod" />
            <input name="nazwa" className="pole flex-1 py-1" placeholder="nazwa" aria-label="Nowa nazwa" />
            <button className="przycisk-jasny px-2 py-1 text-xs">Dodaj</button>
          </form>
        </section>
      ))}
    </div>
  );
}

const GLOWNE_DOKUMENTY = TYPY_DOKUMENTOW.filter((t) => t.blokuje);
const czyKierowca = (p: { stanowisko: string; rola: string }) => /kierowca/i.test(p.stanowisko) || p.rola === 'kierowca';

function Dokumenty({ lista, dokumenty, q, wszyscy }: { lista: (typeof pracownicy.$inferSelect)[]; dokumenty: Awaited<ReturnType<typeof aktualneDokumenty>>; q: string; wszyscy: boolean }) {
  const osoby = lista.filter((p) => statusPozwalaNaLogowanie(p.status) && (wszyscy || czyKierowca(p))
    && (!q || `${p.imie} ${p.nazwisko} ${p.pseudonim} ${p.id}`.toLowerCase().includes(q)));
  const dok = (id: string, typ: string) => dokumenty.find((d) => d.pracownikId === id && d.typ === typ);
  const problemy = osoby.filter((p) => GLOWNE_DOKUMENTY.some((t) => ['po', 'wkrotce'].includes(stanTerminu(dok(p.id, t.kod)?.dataDo ?? null).kod))).length;
  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-600">Terminy dokumentów kierowców. Rozpiska <b>blokuje</b> kierowcę (jako prowadzącego auto) z przeterminowanym prawem jazdy, badaniami, kodem 95 lub kartą kierowcy i ostrzega 14 dni wcześniej. Kliknij osobę, aby wpisać numer prawa jazdy i terminy.{problemy > 0 && <b className="text-rose-700"> Do odnowienia lub po terminie: {problemy}.</b>}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Szukaj tab="dokumenty" q={q} placeholder="nazwisko, imię, pseudonim" />
        <Link href={`/slowniki?tab=dokumenty${wszyscy ? '' : '&wszyscy=tak'}`} className="text-sm text-zinc-500 underline">{wszyscy ? 'tylko kierowcy' : 'wszyscy aktywni pracownicy'}</Link>
      </div>
      <div className="karta overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-zinc-50 text-left text-xs text-zinc-500"><tr>
            <th className="px-3 py-2">Pracownik</th><th className="px-3 py-2">Prawo jazdy</th>
            {GLOWNE_DOKUMENTY.map((t) => <th key={t.kod} className="px-3 py-2">{t.krotko}</th>)}
          </tr></thead>
          <tbody>
            {osoby.map((p) => (
              <tr key={p.id} className="border-b border-zinc-100 hover:bg-zinc-50">
                <td className="px-3 py-2 font-medium"><Link href={`/slowniki/pracownik/${p.id}`} className="text-marka hover:underline">{p.nazwisko} {p.imie}</Link><span className="block text-xs font-normal text-zinc-500">{[p.id, p.pseudonim, p.stanowisko].filter(Boolean).join(' · ')}</span></td>
                <td className="px-3 py-2 text-xs">{p.nrPrawaJazdy || <span className="text-zinc-400">—</span>}{p.kategoriePj && <span className="block text-zinc-500">kat. {p.kategoriePj}</span>}</td>
                {GLOWNE_DOKUMENTY.map((t) => {
                  const d = dok(p.id, t.kod);
                  const st = stanTerminu(d?.dataDo ?? null);
                  return <td key={t.kod} className="whitespace-nowrap px-3 py-2">{d ? <>{fmtData(d.dataDo)}<span className={`block text-xs ${st.kolor}`}>{st.tekst}</span></> : <span className="text-zinc-400">—</span>}</td>;
                })}
              </tr>
            ))}
            {!osoby.length && <tr><td colSpan={2 + GLOWNE_DOKUMENTY.length} className="px-3 py-4 text-zinc-500">Brak osób.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

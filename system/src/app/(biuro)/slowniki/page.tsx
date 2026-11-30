import Link from 'next/link';
import { asc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { pracownicy, slownik, brygadyMpo } from '@/db/schema';
import { statusPozwalaNaLogowanie } from '@/lib/pracownicy';
import { kierowcyZPowiadomieniami } from '@/lib/push';
import { zapiszPozycje, usunPozycje } from './actions';
import { NowyPracownik, DanePracownika, PinPracownika } from './formularze';

export const metadata = { title: 'Słowniki' };

const ZAKLADKI = [
  { kod: 'pracownicy', nazwa: 'Pracownicy i PIN-y' }, { kod: 'brygady', nazwa: 'Brygady MPO' }, { kod: 'inne', nazwa: 'Kategorie, sektory, powody…' },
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
                <td className="px-3 py-2 font-medium">{p.nazwisko} {p.imie}</td>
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

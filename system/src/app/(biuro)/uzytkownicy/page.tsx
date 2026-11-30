import { asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { uzytkownicy } from '@/db/schema';
import { wymagajBiura } from '@/lib/auth';
import { przelaczAktywnosc } from './actions';
import { NowyUzytkownik, ResetHasla } from '@/components/formularze-kont';

export const metadata = { title: 'Użytkownicy' };

export default async function Uzytkownicy() {
  const ja = await wymagajBiura(true);
  const lista = await (await getDb()).select().from(uzytkownicy).orderBy(asc(uzytkownicy.nazwa));
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold">Użytkownicy biura i serwisy</h1>
      <p className="text-sm text-zinc-600">Inicjały dyspozytora zapisują się przy każdym nowym zgłoszeniu (jak kolumna „Dyspozytor przyjmujący” w dzienniku: RM, AN, ŁM…).</p>
      <p className="text-sm text-zinc-600"><b>Serwis zewnętrzny</b> — jedno konto na firmę (nazwa = nazwa warsztatu). Loguje się tym samym formularzem i widzi tylko panel serwisu: listę pojazdów, otwarte usterki (bez danych kierowców), historię serwisową. Może przyjąć auto, oznaczyć „gotowe do odbioru” i dopisywać prace z kosztem. Nie widzi zgłoszeń, pracowników, urlopów, rozpiski ani dokumentów pojazdów.</p>
      <NowyUzytkownik />
      <div className="karta overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-zinc-50 text-left text-xs text-zinc-500"><tr><th className="px-3 py-2">Osoba</th><th className="px-3 py-2">Login</th><th className="px-3 py-2">Rola</th><th className="px-3 py-2">Hasło</th><th className="px-3 py-2">Konto</th></tr></thead>
          <tbody>
            {lista.map((u) => (
              <tr key={u.id} className={`border-b border-zinc-100 ${u.aktywny ? '' : 'text-zinc-400'}`}>
                <td className="px-3 py-2 font-medium">{u.nazwa} {u.inicjaly && <span className="text-zinc-500">({u.inicjaly})</span>}</td>
                <td className="px-3 py-2 font-mono text-xs">{u.login}</td>
                <td className="px-3 py-2">{u.rola === 'serwis' ? <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs text-sky-800">serwis zewnętrzny</span> : u.rola}</td>
                <td className="px-3 py-2"><ResetHasla id={u.id} /></td>
                <td className="px-3 py-2">
                  {u.id === ja.id ? <span className="text-xs text-zinc-500">to Ty</span> : (
                    <form action={przelaczAktywnosc}><input type="hidden" name="id" value={u.id} /><button className="text-xs underline">{u.aktywny ? 'wyłącz' : 'włącz'}</button></form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

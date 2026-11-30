'use client';
import { useActionState } from 'react';
import { dodajUzytkownika, resetujHaslo, zmienMojeHaslo, type Wynik } from '@/app/(biuro)/uzytkownicy/actions';

const Komunikat = ({ w }: { w: Wynik }) =>
  w.blad ? <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{w.blad}</p>
    : w.ok ? <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{w.ok}</p> : null;

export function NowyUzytkownik() {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(dodajUzytkownika, {});
  return (
    <form action={akcja} className="karta grid gap-3 p-5 sm:grid-cols-6">
      <h2 className="text-sm font-semibold sm:col-span-6">Nowe konto biura</h2>
      <div className="sm:col-span-2"><label className="etykieta" htmlFor="nazwa">Imię i nazwisko / nazwa serwisu</label><input id="nazwa" name="nazwa" className="pole" required /></div>
      <div><label className="etykieta" htmlFor="inicjaly">Inicjały</label><input id="inicjaly" name="inicjaly" className="pole uppercase" maxLength={4} placeholder="RM" /></div>
      <div><label className="etykieta" htmlFor="login">Login</label><input id="login" name="login" className="pole" required autoComplete="off" /></div>
      <div><label className="etykieta" htmlFor="rola">Rola</label><select id="rola" name="rola" className="pole"><option value="dyspozytor">dyspozytor</option><option value="admin">administrator</option><option value="serwis">serwis zewnętrzny (konto firmy)</option></select></div>
      <div><label className="etykieta" htmlFor="haslo">Hasło startowe</label><input id="haslo" name="haslo" type="password" className="pole" minLength={10} required autoComplete="new-password" /></div>
      <div className="sm:col-span-6 flex items-center gap-3"><button className="przycisk" disabled={trwa}>Dodaj konto</button><Komunikat w={w} /></div>
    </form>
  );
}

export function ResetHasla({ id }: { id: number }) {
  const [w, akcja] = useActionState<Wynik, FormData>(resetujHaslo, {});
  return (
    <form action={akcja} className="flex items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <input name="haslo" type="password" className="pole w-40 py-1" placeholder="nowe hasło" minLength={10} autoComplete="new-password" aria-label="Nowe hasło" />
      <button className="przycisk-jasny px-2 py-1 text-xs">Ustaw</button>
      {(w.ok || w.blad) && <span className={`text-xs ${w.blad ? 'text-rose-600' : 'text-emerald-700'}`}>{w.blad ?? w.ok}</span>}
    </form>
  );
}

export function MojeHaslo() {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(zmienMojeHaslo, {});
  return (
    <form action={akcja} className="karta max-w-md space-y-3 p-5">
      <h2 className="text-sm font-semibold">Zmiana hasła</h2>
      <div><label className="etykieta" htmlFor="stare">Obecne hasło</label><input id="stare" name="stare" type="password" className="pole" required autoComplete="current-password" /></div>
      <div><label className="etykieta" htmlFor="nowe">Nowe hasło (min. 10 znaków)</label><input id="nowe" name="nowe" type="password" className="pole" minLength={10} required autoComplete="new-password" /></div>
      <div><label className="etykieta" htmlFor="nowe2">Powtórz nowe hasło</label><input id="nowe2" name="nowe2" type="password" className="pole" minLength={10} required autoComplete="new-password" /></div>
      <Komunikat w={w} />
      <button className="przycisk" disabled={trwa}>Zmień hasło</button>
    </form>
  );
}

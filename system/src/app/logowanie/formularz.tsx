'use client';
import { useActionState } from 'react';
import { zalogujBiuro, zalogujKierowce, type StanLogowania } from './actions';

export function FormularzBiura() {
  const [stan, akcja, trwa] = useActionState<StanLogowania, FormData>(zalogujBiuro, {});
  return (
    <form action={akcja} className="space-y-4">
      <div>
        <label className="etykieta" htmlFor="login">Login</label>
        <input id="login" name="login" className="pole" autoComplete="username" required autoFocus />
      </div>
      <div>
        <label className="etykieta" htmlFor="haslo">Hasło</label>
        <input id="haslo" name="haslo" type="password" className="pole" autoComplete="current-password" required />
      </div>
      {stan.blad && <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{stan.blad}</p>}
      <button className="przycisk w-full" disabled={trwa}>{trwa ? 'Logowanie…' : 'Zaloguj'}</button>
    </form>
  );
}

export function FormularzKierowcy({ kierowcy }: { kierowcy: { id: string; etykieta: string }[] }) {
  const [stan, akcja, trwa] = useActionState<StanLogowania, FormData>(zalogujKierowce, {});
  return (
    <form action={akcja} className="space-y-5">
      <div>
        <label className="etykieta text-sm" htmlFor="pracownik">Kim jesteś?</label>
        <select id="pracownik" name="pracownik" className="pole py-3 text-base" required defaultValue="">
          <option value="" disabled>— wybierz z listy —</option>
          {kierowcy.map((k) => <option key={k.id} value={k.id}>{k.etykieta}</option>)}
        </select>
      </div>
      <div>
        <label className="etykieta text-sm" htmlFor="pin">PIN</label>
        <input id="pin" name="pin" type="password" inputMode="numeric" pattern="[0-9]{4,8}" className="pole py-3 text-center text-2xl tracking-[0.5em]" autoComplete="current-password" required />
      </div>
      {stan.blad && <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{stan.blad}</p>}
      <button className="przycisk w-full py-3 text-base" disabled={trwa}>{trwa ? 'Logowanie…' : 'Zaloguj'}</button>
    </form>
  );
}

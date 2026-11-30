'use client';
import { useActionState } from 'react';
import { dodajSekcje, zapiszSekcje, type Wynik } from './sekcje-actions';

const Info = ({ w }: { w: Wynik }) => (w.ok || w.blad ? <span className={`text-xs ${w.blad ? 'text-rose-600' : 'text-emerald-700'}`}>{w.blad ?? w.ok}</span> : null);

export function FormSekcja({ s }: { s: { kod: string; nazwa: string; bezAuta: boolean; aktywna: boolean } }) {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(zapiszSekcje, {});
  return (
    <form action={akcja} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="kod" value={s.kod} />
      <input name="nazwa" defaultValue={s.nazwa} className="pole w-56" aria-label={`Nazwa sekcji ${s.kod}`} required maxLength={40} />
      <label className="flex items-center gap-1 text-xs" title="Kierowca bez auta w tej sekcji nie jest ostrzeżeniem (np. Baza)"><input type="checkbox" name="bez_auta" value="tak" defaultChecked={s.bezAuta} /> bez auta</label>
      <label className="flex items-center gap-1 text-xs" title="Wyłączona sekcja nie pojawia się w nowych rozpiskach; historia zostaje"><input type="checkbox" name="aktywna" value="tak" defaultChecked={s.aktywna} /> aktywna</label>
      <button className="przycisk-jasny px-2 py-1 text-xs" disabled={trwa}>Zapisz</button>
      <Info w={w} />
    </form>
  );
}

export function FormNowaSekcja() {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(dodajSekcje, {});
  return (
    <form action={akcja} key={w.ok} className="karta flex flex-wrap items-end gap-3 p-4">
      <div><label className="etykieta" htmlFor="ns-nazwa">Nowa sekcja</label><input id="ns-nazwa" name="nazwa" className="pole w-56" placeholder="np. Wieliczka" required maxLength={40} /></div>
      <div><label className="etykieta" htmlFor="ns-kod">Kod (opcjonalnie)</label><input id="ns-kod" name="kod" className="pole w-24 uppercase" placeholder="auto" maxLength={6} /></div>
      <label className="flex items-center gap-1 pb-2 text-xs"><input type="checkbox" name="bez_auta" value="tak" /> bez auta</label>
      <button className="przycisk" disabled={trwa}>Dodaj sekcję</button>
      <Info w={w} />
    </form>
  );
}

'use client';
import { useActionState } from 'react';
import { zglosUsterke, type WynikUsterki } from './actions';

export function FormUsterki({ auta, domyslne }: { auta: { id: string; etykieta: string }[]; domyslne: string }) {
  const [w, akcja, trwa] = useActionState<WynikUsterki, FormData>(zglosUsterke, {});
  return (
    <form action={akcja} key={w.ok} className="karta space-y-4 p-4">
      <div>
        <label className="etykieta text-sm" htmlFor="pojazd">Auto</label>
        <select id="pojazd" name="pojazd" className="pole py-3 text-base" defaultValue={domyslne} required>
          <option value="" disabled>— wybierz —</option>
          {auta.map((a) => <option key={a.id} value={a.id}>{a.etykieta}</option>)}
        </select>
      </div>
      <div>
        <label className="etykieta text-sm" htmlFor="opis">Co się dzieje?</label>
        <textarea id="opis" name="opis" rows={4} className="pole text-base" required placeholder="np. wyciek oleju z hydrauliki, nie działa lewy kierunkowskaz" />
      </div>
      <label className="flex items-center gap-2 rounded-md bg-rose-50 p-3 text-base text-rose-900"><input type="checkbox" name="pilne" value="tak" className="h-5 w-5" /> Pilne — auto nie powinno jeździć</label>
      <div>
        <label className="etykieta text-sm" htmlFor="zdjecie">Zdjęcie (opcjonalnie)</label>
        <input id="zdjecie" name="zdjecie" type="file" accept="image/*" capture="environment" className="pole py-2" />
      </div>
      {w.blad && <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{w.blad}</p>}
      {w.ok && <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{w.ok}</p>}
      <button className="przycisk w-full py-3 text-base" disabled={trwa}>{trwa ? 'Wysyłanie…' : 'Zgłoś usterkę'}</button>
    </form>
  );
}

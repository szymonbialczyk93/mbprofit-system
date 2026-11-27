'use client';
import { useActionState, useRef } from 'react';
import { dodajNieobecnosc, type WynikUrlopu } from '../actions';

type Props = { pracownicy: { id: string; etykieta: string }[]; typy: { kod: string; nazwa: string }[]; dzis: string };

export function FormularzNieobecnosci({ pracownicy, typy, dzis }: Props) {
  const [w, akcja, trwa] = useActionState<WynikUrlopu, FormData>(dodajNieobecnosc, {});
  const mimo = useRef<HTMLInputElement>(null);
  const d = w.dane ?? {}; // po ostrzeżeniu/błędzie formularz wraca z wpisanymi danymi
  return (
    <form action={akcja} className="karta space-y-4 p-5" key={JSON.stringify(w)}>
      <input ref={mimo} type="hidden" name="mimo" value="" />
      <div>
        <label className="etykieta" htmlFor="pracownik">Pracownik</label>
        <select id="pracownik" name="pracownik" className="pole" required defaultValue={d.pracownik ?? ''}>
          <option value="" disabled>— wybierz —</option>
          {pracownicy.map((p) => <option key={p.id} value={p.id}>{p.etykieta}</option>)}
        </select>
      </div>
      <div>
        <label className="etykieta" htmlFor="typ">Rodzaj</label>
        <select id="typ" name="typ" className="pole" defaultValue={d.typ || 'U'}>{typy.map((t) => <option key={t.kod} value={t.kod}>{t.kod} — {t.nazwa}</option>)}</select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="etykieta" htmlFor="od">Od</label><input id="od" name="od" type="date" className="pole" defaultValue={d.od || dzis} required /></div>
        <div><label className="etykieta" htmlFor="do">Do (włącznie)</label><input id="do" name="do" type="date" className="pole" defaultValue={d.do || dzis} required /></div>
      </div>
      <div>
        <label className="etykieta" htmlFor="uwagi">Uwagi</label>
        <input id="uwagi" name="uwagi" className="pole" defaultValue={d.uwagi} placeholder="np. badania okresowe, kończy o 10:00" />
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="zatwierdz" value="tak" defaultChecked={w.dane ? d.zatwierdz === 'tak' : true} /> od razu zatwierdź (wpis przez biuro)</label>

      {w.blad && <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{w.blad}</p>}
      {w.ok && <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{w.ok}</p>}
      {w.ostrzezenia && (
        <div role="alert" className="space-y-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="font-medium">Uwaga:</p>
          <ul className="list-disc pl-5">{w.ostrzezenia.map((o) => <li key={o}>{o}</li>)}</ul>
          <button type="submit" onClick={() => { if (mimo.current) mimo.current.value = 'tak'; }} className="przycisk-jasny">Zapisz mimo to</button>
        </div>
      )}
      <button className="przycisk" disabled={trwa} onClick={() => { if (mimo.current) mimo.current.value = ''; }}>{trwa ? 'Zapisywanie…' : 'Zapisz'}</button>
    </form>
  );
}

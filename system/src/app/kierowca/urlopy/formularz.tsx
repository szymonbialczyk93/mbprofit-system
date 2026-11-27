'use client';
import { useActionState, useRef } from 'react';
import { zlozWniosek, type WynikWniosku } from './actions';

const TYPY = [
  { kod: 'U', nazwa: 'Urlop wypoczynkowy' }, { kod: 'UZ', nazwa: 'Urlop na żądanie' }, { kod: 'L4', nazwa: 'Zwolnienie lekarskie (L4)' },
  { kod: 'O', nazwa: 'Okolicznościowy / opieka / inne' }, { kod: 'UB', nazwa: 'Urlop bezpłatny' },
];

export function WniosekKierowcy({ dzis }: { dzis: string }) {
  const [w, akcja, trwa] = useActionState<WynikWniosku, FormData>(zlozWniosek, {});
  const mimo = useRef<HTMLInputElement>(null);
  const d = w.dane ?? {};
  return (
    <form action={akcja} className="karta space-y-4 p-4" key={JSON.stringify(w)}>
      <h2 className="font-semibold">Nowy wniosek</h2>
      <input ref={mimo} type="hidden" name="mimo" value="" />
      <div>
        <label className="etykieta text-sm" htmlFor="typ">Rodzaj</label>
        <select id="typ" name="typ" className="pole py-3 text-base" defaultValue={d.typ || 'U'}>{TYPY.map((t) => <option key={t.kod} value={t.kod}>{t.nazwa}</option>)}</select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="etykieta text-sm" htmlFor="od">Od</label><input id="od" name="od" type="date" className="pole py-3 text-base" defaultValue={d.od || dzis} min={dzis} required /></div>
        <div><label className="etykieta text-sm" htmlFor="do">Do</label><input id="do" name="do" type="date" className="pole py-3 text-base" defaultValue={d.do || dzis} min={dzis} required /></div>
      </div>
      <input name="uwagi" className="pole py-3 text-base" defaultValue={d.uwagi} placeholder="Uwagi (opcjonalnie)" aria-label="Uwagi" />
      {w.blad && <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{w.blad}</p>}
      {w.ok && <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{w.ok}</p>}
      {w.ostrzezenia && (
        <div role="alert" className="space-y-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <ul className="list-disc pl-5">{w.ostrzezenia.map((o) => <li key={o}>{o}</li>)}</ul>
          <button type="submit" onClick={() => { if (mimo.current) mimo.current.value = 'tak'; }} className="przycisk-jasny w-full py-3">Wyślij mimo to</button>
        </div>
      )}
      <button className="przycisk w-full py-3 text-base" disabled={trwa} onClick={() => { if (mimo.current) mimo.current.value = ''; }}>{trwa ? 'Wysyłanie…' : 'Wyślij wniosek'}</button>
    </form>
  );
}

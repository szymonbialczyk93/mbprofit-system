'use client';
import { useActionState } from 'react';
import { zapiszPrawoJazdy, dodajDokumentKierowcy, type Wynik } from './dokumenty-actions';
import { TYPY_DOKUMENTOW } from '@/lib/dokumenty-kierowcow';

const Komunikat = ({ w }: { w: Wynik }) =>
  w.blad ? <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{w.blad}</p>
    : w.ok ? <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{w.ok}</p> : null;

export function FormPrawoJazdy({ id, nr, kategorie }: { id: string; nr: string; kategorie: string }) {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(zapiszPrawoJazdy, {});
  return (
    <form action={akcja} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <div><label className="etykieta" htmlFor="pj-nr">Numer prawa jazdy</label><input id="pj-nr" name="nr_pj" defaultValue={nr} className="pole w-56 uppercase" placeholder="np. 01234/22/1261" /></div>
      <div><label className="etykieta" htmlFor="pj-kat">Kategorie</label><input id="pj-kat" name="kategorie" defaultValue={kategorie} className="pole w-40 uppercase" placeholder="B, C, C+E" /></div>
      <button className="przycisk-jasny" disabled={trwa}>Zapisz</button>
      <Komunikat w={w} />
    </form>
  );
}

export function FormDokumentKierowcy({ id }: { id: string }) {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(dodajDokumentKierowcy, {});
  return (
    <form action={akcja} key={w.ok} className="grid gap-2 sm:grid-cols-6">
      <input type="hidden" name="id" value={id} />
      <select name="typ" className="pole sm:col-span-2" aria-label="Rodzaj dokumentu">{TYPY_DOKUMENTOW.map((t) => <option key={t.kod} value={t.kod}>{t.nazwa}</option>)}</select>
      <input name="data_do" type="date" className="pole" aria-label="Ważne do" title="ważne do" required />
      <input name="numer" className="pole" placeholder="numer dokumentu" aria-label="Numer" />
      <input name="uwagi" className="pole" placeholder="uwagi" aria-label="Uwagi" />
      <button className="przycisk-jasny" disabled={trwa}>Dodaj</button>
      <div className="sm:col-span-6"><Komunikat w={w} /></div>
    </form>
  );
}

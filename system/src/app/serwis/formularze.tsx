'use client';
import { startTransition, useActionState } from 'react';
import { przyjmij, dodajWpis, type Wynik } from './actions';
import { pomniejsz } from '@/components/kierowca-klient';
import { CzynnosciPrzegladow } from '@/components/czynnosci-przegladow';

const Komunikat = ({ w }: { w: Wynik }) =>
  w.blad ? <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{w.blad}</p>
    : w.ok ? <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{w.ok}</p> : null;

export function FormPrzyjecie({ pojazdId }: { pojazdId: string }) {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(przyjmij, {});
  return (
    <form action={akcja} className="space-y-2">
      <input type="hidden" name="pojazd" value={pojazdId} />
      <p className="text-sm text-zinc-600">Auto jest w pracy. Gdy przyjedzie do Ciebie, przyjmij je — biuro zobaczy, że jest w serwisie, i nie wyśle go na trasę.</p>
      <textarea name="opis" rows={2} className="pole" placeholder="powód / zakres przyjęcia (opcjonalnie), np. przegląd okresowy, wyciek hydrauliki" aria-label="Powód przyjęcia" />
      <div className="flex items-center gap-3"><button className="przycisk" disabled={trwa}>{trwa ? 'Zapisywanie…' : 'Przyjmij auto do serwisu'}</button><Komunikat w={w} /></div>
    </form>
  );
}

export function FormWpis({ pojazdId, kategorie, usterki, dzis }: { pojazdId: string; kategorie: { kod: string; nazwa: string }[]; usterki: { id: number; opis: string }[]; dzis: string }) {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(dodajWpis, {});

  // zdjęcia z telefonu są pomniejszane przed wysłaniem (limit przesyłu i szybkość w warsztacie)
  async function wyslij(fd: FormData) {
    const wynik = new FormData();
    for (const [k, v] of fd.entries()) {
      if (k === 'pliki' && v instanceof File) {
        if (!v.size) continue;
        if (v.type.startsWith('image/') && v.type !== 'image/gif') {
          try { wynik.append('pliki', new File([await pomniejsz(v)], v.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })); continue; } catch { /* wyślij oryginał */ }
        }
        wynik.append('pliki', v);
      } else wynik.append(k, v);
    }
    startTransition(() => akcja(wynik));
  }

  return (
    <form action={wyslij} key={w.ok} className="grid gap-2 sm:grid-cols-6">
      <input type="hidden" name="pojazd" value={pojazdId} />
      <div><label className="etykieta" htmlFor="w-data">Data</label><input id="w-data" name="data" type="date" defaultValue={dzis} max={dzis} className="pole" required /></div>
      <div className="sm:col-span-3"><label className="etykieta" htmlFor="w-kat">Rodzaj prac</label><select id="w-kat" name="kategoria" className="pole">{kategorie.map((k) => <option key={k.kod} value={k.kod}>{k.nazwa}</option>)}</select></div>
      <div className="sm:col-span-2"><label className="etykieta" htmlFor="w-km">Przebieg (km)</label><input id="w-km" name="przebieg" className="pole" inputMode="numeric" placeholder="np. 245300" /></div>
      <div className="sm:col-span-6"><label className="etykieta" htmlFor="w-zakres">Wykonane prace, wymienione części</label><textarea id="w-zakres" name="zakres" rows={3} className="pole" required /></div>
      <div className="sm:col-span-2"><label className="etykieta" htmlFor="w-koszt">Koszt netto (zł)</label><input id="w-koszt" name="koszt" className="pole" inputMode="decimal" placeholder="np. 1250,00" /></div>
      <div className="sm:col-span-2"><label className="etykieta" htmlFor="w-fv">Nr faktury (opcjonalnie)</label><input id="w-fv" name="faktura" className="pole" /></div>
      <div className="sm:col-span-2"><label className="etykieta" htmlFor="w-pliki">Zdjęcia / PDF (do 5)</label><input id="w-pliki" name="pliki" type="file" multiple accept="image/*,.pdf" className="pole py-1.5" /></div>
      <CzynnosciPrzegladow />
      {usterki.length > 0 && (
        <fieldset className="text-sm sm:col-span-6"><legend className="etykieta">Te prace usuwają usterki:</legend>
          {usterki.map((u) => <label key={u.id} className="mr-4 inline-flex items-center gap-1.5"><input type="checkbox" name="usterka" value={u.id} /> {u.opis}</label>)}
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-6"><button className="przycisk" disabled={trwa}>{trwa ? 'Zapisywanie…' : 'Dodaj wpis'}</button><Komunikat w={w} /></div>
    </form>
  );
}

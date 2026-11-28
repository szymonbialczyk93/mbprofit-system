'use client';
import { useActionState } from 'react';
import type { Pracownik } from '@/db/schema';
import { STATUSY_PRACOWNIKOW, statusPozwalaNaLogowanie } from '@/lib/pracownicy';
import { dodajPracownika, zapiszPracownika, ustawPin, type WynikPracownika } from './actions';

const Komunikat = ({ w }: { w: WynikPracownika }) =>
  w.blad ? <p role="alert" className="text-xs text-rose-700">{w.blad}</p>
    : w.ok ? <p role="status" className="text-xs text-emerald-700">{w.ok}</p> : null;

export function NowyPracownik() {
  const [w, akcja, trwa] = useActionState<WynikPracownika, FormData>(dodajPracownika, {});
  return (
    <form action={akcja} key={w.ok} className="karta grid gap-3 p-5 sm:grid-cols-4">
      <h2 className="text-sm font-semibold sm:col-span-4">Dodaj pracownika</h2>
      <div><label className="etykieta" htmlFor="p-imie">Imię</label><input id="p-imie" name="imie" className="pole" maxLength={100} required /></div>
      <div><label className="etykieta" htmlFor="p-nazwisko">Nazwisko</label><input id="p-nazwisko" name="nazwisko" className="pole" maxLength={100} required /></div>
      <div><label className="etykieta" htmlFor="p-pseudonim">Pseudonim</label><input id="p-pseudonim" name="pseudonim" className="pole" /></div>
      <div><label className="etykieta" htmlFor="p-telefon">Telefon</label><input id="p-telefon" name="telefon" type="tel" className="pole" /></div>
      <div><label className="etykieta" htmlFor="p-firma">Firma</label><input id="p-firma" name="firma" className="pole" /></div>
      <div><label className="etykieta" htmlFor="p-umowa">Umowa</label><input id="p-umowa" name="umowa" className="pole" placeholder="np. UOP" /></div>
      <div className="sm:col-span-2"><label className="etykieta" htmlFor="p-stanowisko">Stanowisko</label><input id="p-stanowisko" name="stanowisko" className="pole" placeholder="np. Kierowca lub Ładowacz" /></div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-4">
        <button className="przycisk" disabled={trwa}>{trwa ? 'Dodawanie…' : 'Dodaj pracownika'}</button>
        <Komunikat w={w} />
      </div>
      <p className="text-xs text-zinc-500 sm:col-span-4">ID jest nadawane automatycznie. Nowy pracownik jest aktywny, ale dostęp do telefonu otrzyma dopiero po nadaniu PIN-u.</p>
    </form>
  );
}

export function DanePracownika({ p }: { p: Pick<Pracownik, 'id' | 'pseudonim' | 'telefon' | 'status'> }) {
  const [w, akcja, trwa] = useActionState<WynikPracownika, FormData>(zapiszPracownika, {});
  return (
    <form action={akcja} className="flex flex-wrap gap-1">
      <input type="hidden" name="id" value={p.id} />
      <input name="pseudonim" defaultValue={p.pseudonim} className="pole w-28 py-1" placeholder="pseudonim" aria-label="Pseudonim" />
      <input name="telefon" defaultValue={p.telefon} className="pole w-32 py-1" placeholder="telefon" aria-label="Telefon" />
      <select name="status" defaultValue={p.status} className="pole w-36 py-1" aria-label="Status">{STATUSY_PRACOWNIKOW.map((s) => <option key={s}>{s}</option>)}</select>
      <button className="przycisk-jasny px-2 py-1 text-xs" disabled={trwa}>Zapisz</button>
      <div className="w-full"><Komunikat w={w} /></div>
    </form>
  );
}

export function PinPracownika({ id, status, maPin }: { id: string; status: string; maPin: boolean }) {
  const [w, akcja, trwa] = useActionState<WynikPracownika, FormData>(ustawPin, {});
  if (!statusPozwalaNaLogowanie(status)) return <p className="text-xs text-zinc-500">Dostęp wyłączony. Aby nadać PIN, najpierw zmień status pracownika.</p>;
  return (
    <form action={akcja} className="flex flex-wrap items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <input name="pin" inputMode="numeric" pattern="[0-9]{4,8}" className="pole w-24 py-1" placeholder={maPin ? 'nowy PIN' : 'PIN'} aria-label="PIN" autoComplete="new-password" />
      <button className="przycisk-jasny px-2 py-1 text-xs" disabled={trwa}>Ustaw</button>
      {maPin && <><span className="text-xs text-emerald-700">✓ ma PIN</span><button name="usun" value="tak" className="text-xs text-rose-600 underline" disabled={trwa}>usuń</button></>}
      <div className="w-full"><Komunikat w={w} /></div>
    </form>
  );
}

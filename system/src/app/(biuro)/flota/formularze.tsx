'use client';
import { useActionState } from 'react';
import { zapiszDanePojazdu, dodajTermin, dodajNaprawe, dodajDokument, przekazDoSerwisu, zapiszPrzeglad, sprzedajPojazd, type Wynik } from './actions';
import { CzynnosciPrzegladow } from '@/components/czynnosci-przegladow';
import { TYPY_ETOLL } from '@/lib/dokumenty-kierowcow';

const Komunikat = ({ w }: { w: Wynik }) =>
  w.blad ? <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{w.blad}</p>
    : w.ok ? <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{w.ok}</p> : null;

type Pojazd = { id: string; nrRej: string; marka: string; model: string; rodzaj: string; firma: string; status: string; zadanie: string; rokProdukcji: string; vin: string; paliwo: string; dmc: string; uwagi: string; przebieg: number | null; etollTyp: string; etollNumer: string; etollUwagi: string };

export function FormDane({ p, statusy }: { p: Pojazd; statusy: { kod: string; nazwa: string }[] }) {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(zapiszDanePojazdu, {});
  const Pole = (n: string, l: string, v: string | number | null, cls = '') => (
    <div className={cls}><label className="etykieta" htmlFor={`d-${n}`}>{l}</label><input id={`d-${n}`} name={n} defaultValue={v ?? ''} className="pole" /></div>
  );
  return (
    <form action={akcja} className="grid gap-3 sm:grid-cols-4">
      <input type="hidden" name="id" value={p.id} />
      {Pole('nr_rej', 'Nr rejestracyjny', p.nrRej)}
      <div><label className="etykieta" htmlFor="d-status">Status</label><select id="d-status" name="status" defaultValue={p.status} className="pole">{statusy.map((s) => <option key={s.kod} value={s.kod}>{s.nazwa}</option>)}</select></div>
      {Pole('marka', 'Marka', p.marka)}{Pole('model', 'Model', p.model)}
      {Pole('rodzaj', 'Rodzaj', p.rodzaj)}{Pole('firma', 'Firma (właściciel)', p.firma)}{Pole('rok', 'Rok produkcji', p.rokProdukcji)}{Pole('paliwo', 'Paliwo', p.paliwo)}
      {Pole('vin', 'VIN', p.vin, 'sm:col-span-2')}{Pole('dmc', 'DMC [kg]', p.dmc)}{Pole('przebieg', 'Przebieg [km]', p.przebieg)}
      {Pole('zadanie', 'Przeznaczenie / zadanie', p.zadanie, 'sm:col-span-2')}{Pole('uwagi', 'Uwagi', p.uwagi, 'sm:col-span-2')}
      <div><label className="etykieta" htmlFor="d-etoll">e-TOLL</label><select id="d-etoll" name="etoll_typ" defaultValue={p.etollTyp} className="pole"><option value="">— nie przypisano —</option>{TYPY_ETOLL.map((t) => <option key={t.kod} value={t.kod}>{t.nazwa}</option>)}</select></div>
      {Pole('etoll_numer', 'e-TOLL: nr urządzenia OBU / identyfikator', p.etollNumer)}{Pole('etoll_uwagi', 'e-TOLL: uwagi (konto, operator ZSL)', p.etollUwagi, 'sm:col-span-2')}
      <div className="flex items-center gap-3 sm:col-span-4"><button className="przycisk" disabled={trwa}>Zapisz dane</button><Komunikat w={w} /></div>
    </form>
  );
}

export function FormTermin({ pojazdId, typy, dzis }: { pojazdId: string; typy: readonly { kod: string; nazwa: string }[]; dzis: string }) {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(dodajTermin, {});
  return (
    <form action={akcja} key={w.ok} className="grid gap-2 sm:grid-cols-6">
      <input type="hidden" name="pojazd" value={pojazdId} />
      <select name="typ" className="pole sm:col-span-2" aria-label="Rodzaj terminu" defaultValue="BT">{typy.map((t) => <option key={t.kod} value={t.kod}>{t.nazwa}</option>)}</select>
      <input name="data_od" type="date" className="pole" aria-label="Od (data badania / początek polisy)" title="od" defaultValue={dzis} />
      <input name="data_do" type="date" className="pole" aria-label="Ważne do" title="ważne do" required />
      <input name="firma" className="pole sm:col-span-2" placeholder="ubezpieczyciel / stacja / leasing" aria-label="Firma" />
      <input name="numer" className="pole sm:col-span-2" placeholder="nr polisy / umowy" aria-label="Numer" />
      <input name="koszt" className="pole" placeholder="koszt zł" inputMode="decimal" aria-label="Koszt" />
      <input name="uwagi" className="pole sm:col-span-2" placeholder="uwagi" aria-label="Uwagi" />
      <button className="przycisk-jasny" disabled={trwa}>Dodaj termin</button>
      <div className="sm:col-span-6"><Komunikat w={w} /></div>
    </form>
  );
}

export function FormNaprawa({ pojazdId, kategorie, usterki, dzis }: { pojazdId: string; kategorie: { kod: string; nazwa: string }[]; usterki: { id: number; opis: string }[]; dzis: string }) {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(dodajNaprawe, {});
  return (
    <form action={akcja} key={w.ok} className="grid gap-2 sm:grid-cols-6">
      <input type="hidden" name="pojazd" value={pojazdId} />
      <input name="data" type="date" defaultValue={dzis} className="pole" aria-label="Data naprawy" required />
      <select name="kategoria" className="pole sm:col-span-2" aria-label="Kategoria">{kategorie.map((k) => <option key={k.kod} value={k.kod}>{k.nazwa}</option>)}</select>
      <input name="warsztat" className="pole sm:col-span-2" placeholder="warsztat / serwis" aria-label="Warsztat" />
      <input name="przebieg" className="pole" placeholder="przebieg km" inputMode="numeric" aria-label="Przebieg" />
      <textarea name="zakres" rows={2} className="pole sm:col-span-6" placeholder="zakres prac, części" aria-label="Zakres" required />
      <input name="koszt" className="pole" placeholder="koszt netto zł" inputMode="decimal" aria-label="Koszt netto" />
      <input name="faktura" className="pole sm:col-span-2" placeholder="nr faktury" aria-label="Nr faktury" />
      <input name="plik" type="file" accept=".pdf,image/*" className="pole sm:col-span-3 py-1.5" aria-label="Faktura (PDF lub zdjęcie)" />
      <CzynnosciPrzegladow />
      {usterki.length > 0 && (
        <fieldset className="sm:col-span-6 text-sm"><legend className="etykieta">Ta naprawa usuwa usterki:</legend>
          {usterki.map((u) => <label key={u.id} className="mr-4 inline-flex items-center gap-1.5"><input type="checkbox" name="usterka" value={u.id} /> {u.opis}</label>)}
        </fieldset>
      )}
      <div className="flex items-center gap-3 sm:col-span-6"><button className="przycisk-jasny" disabled={trwa}>{trwa ? 'Zapisywanie…' : 'Dodaj naprawę'}</button><Komunikat w={w} /></div>
    </form>
  );
}

export function FormDokument({ pojazdId }: { pojazdId: string }) {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(dodajDokument, {});
  return (
    <form action={akcja} key={w.ok} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="pojazd" value={pojazdId} />
      <select name="rodzaj" className="pole w-auto" aria-label="Rodzaj dokumentu">
        <option value="dowod">Dowód rejestracyjny</option><option value="polisa">Polisa</option><option value="umowa">Umowa / leasing</option>
        <option value="zdjecie">Zdjęcie</option><option value="inne">Inne</option>
      </select>
      <input name="nazwa" className="pole w-48" placeholder="opis (opcjonalnie)" aria-label="Opis" />
      <input name="plik" type="file" accept=".pdf,image/*" className="pole w-64 py-1.5" required aria-label="Plik" />
      <button className="przycisk-jasny" disabled={trwa}>Wgraj</button>
      <Komunikat w={w} />
    </form>
  );
}

export function FormPrzekazanie({ pojazdId, serwisy }: { pojazdId: string; serwisy: { id: number; nazwa: string }[] }) {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(przekazDoSerwisu, {});
  if (!serwisy.length) return <p className="text-sm text-zinc-500">Brak kont serwisów. Administrator dodaje je w zakładce Użytkownicy (rola „serwis zewnętrzny”).</p>;
  return (
    <form action={akcja} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="pojazd" value={pojazdId} />
      <div><label className="etykieta" htmlFor="p-serwis">Serwis</label><select id="p-serwis" name="serwis" className="pole">{serwisy.map((x) => <option key={x.id} value={x.id}>{x.nazwa}</option>)}</select></div>
      <div className="min-w-48 flex-1"><label className="etykieta" htmlFor="p-opis">Powód / zakres</label><input id="p-opis" name="opis" className="pole" placeholder="np. przegląd okresowy" /></div>
      <button className="przycisk-jasny" disabled={trwa}>Przekaż do serwisu</button>
      <Komunikat w={w} />
    </form>
  );
}

/** Interwał przeglądu (administrator): km i/lub miesiące + ostatnia wymiana sprzed systemu */
export function FormPrzeglad({ pojazdId, typ, p }: { pojazdId: string; typ: string; p?: { interwalKm: number | null; interwalMies: number | null; bazaData: string | null; bazaKm: number | null } }) {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(zapiszPrzeglad, {});
  return (
    <form action={akcja} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="pojazd" value={pojazdId} /><input type="hidden" name="typ" value={typ} />
      <label className="text-xs text-zinc-500">co km<input name="interwal_km" defaultValue={p?.interwalKm ?? ''} className="pole w-28 py-1" inputMode="numeric" placeholder="30000" /></label>
      <label className="text-xs text-zinc-500">co mies.<input name="interwal_mies" defaultValue={p?.interwalMies ?? ''} className="pole w-20 py-1" inputMode="numeric" placeholder="12" /></label>
      <label className="text-xs text-zinc-500" title="Ostatnia wymiana sprzed wprowadzenia systemu — punkt startowy, jeśli nie ma jej w historii napraw">ostatnia wymiana (start)<span className="flex gap-1"><input name="baza_data" type="date" defaultValue={p?.bazaData ?? ''} className="pole w-36 py-1" /><input name="baza_km" defaultValue={p?.bazaKm ?? ''} className="pole w-28 py-1" inputMode="numeric" placeholder="przy km" /></span></label>
      <button className="przycisk-jasny px-2 py-1 text-xs" disabled={trwa}>Zapisz</button>
      {(w.ok || w.blad) && <span className={`text-xs ${w.blad ? 'text-rose-600' : 'text-emerald-700'}`}>{w.blad ?? w.ok}</span>}
    </form>
  );
}

export function FormSprzedaz({ pojazdId, dzis }: { pojazdId: string; dzis: string }) {
  const [w, akcja, trwa] = useActionState<Wynik, FormData>(sprzedajPojazd, {});
  return (
    <form action={akcja} className="grid gap-2 sm:grid-cols-6" onSubmit={(e) => { if (!confirm('Oznaczyć pojazd jako sprzedany? Zniknie z floty, rozpiski i panelu serwisu.')) e.preventDefault(); }}>
      <input type="hidden" name="id" value={pojazdId} />
      <div><label className="etykieta" htmlFor="sp-data">Data sprzedaży</label><input id="sp-data" name="data_sprzedazy" type="date" defaultValue={dzis} max={dzis} className="pole" required /></div>
      <div className="sm:col-span-2"><label className="etykieta" htmlFor="sp-nab">Nabywca</label><input id="sp-nab" name="nabywca" className="pole" placeholder="firma / osoba" /></div>
      <div><label className="etykieta" htmlFor="sp-cena">Cena netto (zł)</label><input id="sp-cena" name="cena" className="pole" inputMode="decimal" /></div>
      <div className="sm:col-span-2"><label className="etykieta" htmlFor="sp-uw">Uwagi (nr faktury, umowy)</label><input id="sp-uw" name="uwagi" className="pole" /></div>
      <div className="flex items-center gap-3 sm:col-span-6"><button className="przycisk-jasny border-rose-300 text-rose-700" disabled={trwa}>Oznacz jako sprzedany</button><Komunikat w={w} /></div>
    </form>
  );
}

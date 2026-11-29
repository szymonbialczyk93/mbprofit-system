'use client';
import { useActionState, useMemo, useRef, useState } from 'react';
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

/** Do wyszukiwania: małe litery bez polskich znaków („Łukasz” → „lukasz”) */
const bezOgonkow = (s: string) => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '');
const MAX_PODPOWIEDZI = 8;

export function FormularzKierowcy({ kierowcy }: { kierowcy: { id: string; etykieta: string }[] }) {
  const [stan, akcja, trwa] = useActionState<StanLogowania, FormData>(zalogujKierowce, {});
  const [szukaj, setSzukaj] = useState('');
  const [wybrany, setWybrany] = useState<{ id: string; etykieta: string } | null>(null);
  const pinRef = useRef<HTMLInputElement>(null);
  const indeks = useMemo(() => kierowcy.map((k) => ({ ...k, slowa: bezOgonkow(k.etykieta).split(/[\s()]+/).filter(Boolean) })), [kierowcy]);
  const fraza = bezOgonkow(szukaj).split(/\s+/).filter(Boolean);
  // każde wpisane słowo musi być początkiem któregoś słowa: nazwiska, imienia lub pseudonimu
  const trafienia = fraza.length ? indeks.filter((k) => fraza.every((f) => k.slowa.some((s) => s.startsWith(f)))) : [];

  const wybierz = (k: { id: string; etykieta: string }) => { setWybrany(k); setTimeout(() => pinRef.current?.focus(), 0); };

  return (
    <form action={akcja} className="space-y-5">
      <div>
        <label className="etykieta text-sm" htmlFor="szukaj">Kim jesteś?</label>
        {wybrany ? (
          <div className="flex items-center justify-between gap-3 rounded-md border border-marka/40 bg-marka/5 px-3 py-3">
            <span className="text-base font-medium">{wybrany.etykieta}</span>
            <button type="button" className="text-sm text-marka underline" onClick={() => { setWybrany(null); setSzukaj(''); }}>zmień</button>
          </div>
        ) : (
          <>
            <input id="szukaj" className="pole py-3 text-base" placeholder="Wpisz nazwisko, imię lub ksywkę" value={szukaj}
              onChange={(e) => setSzukaj(e.target.value)} autoComplete="off" autoCapitalize="words" enterKeyHint="search"
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (trafienia.length === 1) wybierz(trafienia[0]); } }} />
            {fraza.length > 0 && (
              <ul className="mt-2 divide-y divide-zinc-100 overflow-hidden rounded-md border border-zinc-200 bg-white">
                {trafienia.slice(0, MAX_PODPOWIEDZI).map((k) => (
                  <li key={k.id}><button type="button" className="w-full px-3 py-3 text-left text-base hover:bg-zinc-50" onClick={() => wybierz(k)}>{k.etykieta}</button></li>
                ))}
                {!trafienia.length && <li className="px-3 py-3 text-sm text-zinc-500">Nikogo nie znaleziono. Sprawdź pisownię albo zadzwoń do biura.</li>}
                {trafienia.length > MAX_PODPOWIEDZI && <li className="px-3 py-2 text-xs text-zinc-500">…i {trafienia.length - MAX_PODPOWIEDZI} więcej, wpisz więcej liter</li>}
              </ul>
            )}
          </>
        )}
        <input type="hidden" name="pracownik" value={wybrany?.id ?? ''} />
      </div>
      <div>
        <label className="etykieta text-sm" htmlFor="pin">PIN</label>
        <input ref={pinRef} id="pin" name="pin" type="password" inputMode="numeric" pattern="[0-9]{4,8}" className="pole py-3 text-center text-2xl tracking-[0.5em]" autoComplete="current-password" required />
      </div>
      {stan.blad && <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{stan.blad}</p>}
      <button className="przycisk w-full py-3 text-base" disabled={trwa || !wybrany}>{trwa ? 'Logowanie…' : 'Zaloguj'}</button>
      <p className="text-center text-xs text-zinc-500">Telefon zapamięta logowanie na 30 dni od ostatniego użycia.</p>
    </form>
  );
}

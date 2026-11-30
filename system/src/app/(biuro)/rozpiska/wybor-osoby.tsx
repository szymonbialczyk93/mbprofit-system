'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { OsobaInfo, NieobInfo } from '@/lib/rozpiska-walidacja';
import { slowaDoSzukania, pasuje } from '@/lib/szukaj';

/** Gdzie osoba jest już wpisana: id osoby → wiersze (klucz + opis, np. „S 12”) */
export type GdzieOsoba = Map<string, { klucz: string; opis: string }[]>;

/**
 * Wybór osoby w rozpisce z wyszukiwaniem (zamiast listy 80+ nazwisk).
 * Na liście: wolni najpierw; 🟠 = już w rozpisce (w innym wierszu), ⛔ = nieobecny.
 */
export function WyborOsoby({ kluczWiersza, value, onChange, label, osoby, nieob, gdzie }: {
  kluczWiersza: string; value: string | null; onChange: (v: string | null) => void; label: string;
  osoby: OsobaInfo[]; nieob: NieobInfo; gdzie: GdzieOsoba;
}) {
  const [otwarte, setOtwarte] = useState(false);
  const [fraza, setFraza] = useState('');
  const [akt, setAkt] = useState(0);
  const pole = useRef<HTMLInputElement>(null);
  const idListy = useId();
  // lista ma pozycję „fixed”, żeby nie przycinała jej przewijana tabela rozpiski
  const [poz, setPoz] = useState<{ left: number; top: number; dol: boolean } | null>(null);
  useEffect(() => {
    if (!otwarte) return;
    const licz = () => {
      const r = pole.current?.getBoundingClientRect();
      if (!r) return;
      const dol = window.innerHeight - r.bottom > 300 || r.top < 300; // za mało miejsca pod polem — lista nad nim
      setPoz({ left: Math.max(4, Math.min(r.left, window.innerWidth - 332)), top: dol ? r.bottom + 4 : r.top - 4, dol });
    };
    licz();
    window.addEventListener('scroll', licz, true);
    window.addEventListener('resize', licz);
    return () => { window.removeEventListener('scroll', licz, true); window.removeEventListener('resize', licz); };
  }, [otwarte]);
  const indeks = useMemo(() => osoby.map((o) => ({ o, slowa: slowaDoSzukania(o.etykieta) })), [osoby]);

  const inne = (id: string) => (gdzie.get(id) ?? []).filter((g) => g.klucz !== kluczWiersza);
  const blokuje = (id: string) => { const n = nieob[id]; return !!n && (n.status === 'zatwierdzony' || n.typ === 'L4' || n.typ === 'X'); };
  const ranga = (id: string) => (blokuje(id) ? 3 : inne(id).length ? 2 : nieob[id] ? 1 : 0);
  const lista = indeks.filter((x) => !fraza || pasuje(x.slowa, fraza)).map((x) => x.o)
    .sort((a, b) => ranga(a.id) - ranga(b.id));

  const wybrana = value ? osoby.find((o) => o.id === value) : null;
  const wybor = (id: string | null) => { onChange(id); setOtwarte(false); setFraza(''); pole.current?.blur(); };
  const otworz = () => { setOtwarte(true); setFraza(''); setAkt(0); };

  const oznaczenie = (id: string) => {
    const n = nieob[id];
    const g = inne(id);
    return (
      <>
        {n && <span className={`ml-1 shrink-0 rounded px-1 text-[10px] font-semibold ${blokuje(id) ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`}>{blokuje(id) ? `⛔ ${n.typ}` : `wniosek ${n.typ}`}</span>}
        {g.length > 0 && <span className="ml-1 shrink-0 rounded bg-orange-100 px-1 text-[10px] font-semibold text-orange-800" title={`Już w rozpisce: ${g.map((x) => x.opis).join(', ')}`}>🟠 {g.map((x) => x.opis).join(', ')}</span>}
      </>
    );
  };

  const wybranaInne = value ? inne(value) : [];
  return (
    <div className="relative min-w-32">
      <input ref={pole} aria-label={label} role="combobox" aria-expanded={otwarte} aria-controls={idListy} autoComplete="off"
        value={otwarte ? fraza : (wybrana?.etykieta ?? '')} placeholder={otwarte ? 'szukaj: nazwisko, imię, ksywka' : '—'}
        onFocus={otworz} onBlur={() => setOtwarte(false)}
        onChange={(e) => { setFraza(e.target.value); setAkt(e.target.value ? 1 : 0); setOtwarte(true); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAkt((i) => Math.min(i + 1, lista.length)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAkt((i) => Math.max(i - 1, 0)); }
          else if (e.key === 'Enter') { e.preventDefault(); if (otwarte) wybor(akt === 0 ? null : lista[akt - 1]?.id ?? null); }
          else if (e.key === 'Escape') { setOtwarte(false); pole.current?.blur(); }
        }}
        title={wybrana ? [wybrana.etykieta, value && nieob[value] ? `nieobecny: ${nieob[value].typ}` : '', wybranaInne.length ? `już w rozpisce: ${wybranaInne.map((x) => x.opis).join(', ')}` : ''].filter(Boolean).join(' · ') : undefined}
        className={`pole w-full px-1.5 py-1 pr-5 text-xs ${value && blokuje(value) ? 'border-rose-400 bg-rose-50' : wybranaInne.length ? 'border-orange-400 bg-orange-50' : ''}`} />
      {!otwarte && value && (blokuje(value) || wybranaInne.length > 0) && (
        <span className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-[11px]" aria-hidden>{blokuje(value) ? '⛔' : '🟠'}</span>
      )}
      {otwarte && poz && (
        <ul id={idListy} role="listbox" style={{ left: poz.left, top: poz.top, transform: poz.dol ? undefined : 'translateY(-100%)' }}
          className="fixed z-50 max-h-72 w-80 overflow-auto rounded-md border border-zinc-200 bg-white py-1 text-xs shadow-lg"
          onMouseDown={(e) => e.preventDefault() /* zostaw fokus w polu do czasu wyboru */}>
          <li role="option" aria-selected={akt === 0} onClick={() => wybor(null)}
            className={`cursor-pointer px-2 py-1.5 text-zinc-500 ${akt === 0 ? 'bg-zinc-100' : 'hover:bg-zinc-50'}`}>— nikt (wyczyść)</li>
          {lista.map((o, i) => (
            <li key={o.id} role="option" aria-selected={akt === i + 1} onClick={() => wybor(o.id)} onMouseEnter={() => setAkt(i + 1)}
              className={`flex cursor-pointer items-center px-2 py-1.5 ${akt === i + 1 ? 'bg-marka/10' : ''} ${o.id === value ? 'font-semibold' : ''} ${ranga(o.id) === 3 ? 'text-zinc-400' : ''}`}>
              <span className="truncate">{o.etykieta}</span>{oznaczenie(o.id)}
            </li>
          ))}
          {!lista.length && <li className="px-2 py-1.5 text-zinc-500">Nikogo nie znaleziono.</li>}
        </ul>
      )}
    </div>
  );
}

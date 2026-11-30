'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { pasuje } from '@/lib/szukaj';

/** Pozycja listy: ranga 0 = najlepsza (na górze), 3 = niedostępna (wyszarzona, na końcu) */
export type Pozycja = { id: string; etykieta: string; slowa: string[]; ranga: number; znaczki?: ReactNode; stan?: 'blad' | 'uwaga' | null; tytul?: string };

/**
 * Pole wyboru z wyszukiwaniem (zamiast długiej listy) — osoby i auta w rozpisce.
 * Lista ma pozycję „fixed”, żeby nie przycinała jej przewijana tabela rozpiski.
 */
export function Wybieracz({ value, onChange, label, pozycje, podpowiedz, pusta, szerokosc = 'w-80' }: {
  value: string | null; onChange: (v: string | null) => void; label: string; pozycje: Pozycja[];
  podpowiedz: string; pusta: string; szerokosc?: string;
}) {
  const [otwarte, setOtwarte] = useState(false);
  const [fraza, setFraza] = useState('');
  const [akt, setAkt] = useState(0);
  const pole = useRef<HTMLInputElement>(null);
  const idListy = useId();
  const [poz, setPoz] = useState<{ left: number; top: number; dol: boolean } | null>(null);
  useEffect(() => {
    if (!otwarte) return;
    const licz = () => {
      const r = pole.current?.getBoundingClientRect();
      if (!r) return;
      const dol = window.innerHeight - r.bottom > 300 || r.top < 300; // za mało miejsca pod polem — lista nad nim
      setPoz({ left: Math.max(4, Math.min(r.left, window.innerWidth - 372)), top: dol ? r.bottom + 4 : r.top - 4, dol });
    };
    licz();
    window.addEventListener('scroll', licz, true);
    window.addEventListener('resize', licz);
    return () => { window.removeEventListener('scroll', licz, true); window.removeEventListener('resize', licz); };
  }, [otwarte]);

  const lista = pozycje.filter((x) => !fraza || pasuje(x.slowa, fraza)).sort((a, b) => a.ranga - b.ranga);
  const wybrana = value ? pozycje.find((x) => x.id === value) : null;
  const wybor = (id: string | null) => { onChange(id); setOtwarte(false); setFraza(''); pole.current?.blur(); };

  return (
    <div className="relative min-w-28">
      <input ref={pole} aria-label={label} role="combobox" aria-expanded={otwarte} aria-controls={idListy} autoComplete="off"
        value={otwarte ? fraza : (wybrana?.etykieta ?? '')} placeholder={otwarte ? podpowiedz : '—'}
        onFocus={() => { setOtwarte(true); setFraza(''); setAkt(0); }} onBlur={() => setOtwarte(false)}
        onChange={(e) => { setFraza(e.target.value); setAkt(e.target.value ? 1 : 0); setOtwarte(true); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAkt((i) => Math.min(i + 1, lista.length)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAkt((i) => Math.max(i - 1, 0)); }
          else if (e.key === 'Enter') { e.preventDefault(); if (otwarte) wybor(akt === 0 ? null : lista[akt - 1]?.id ?? null); }
          else if (e.key === 'Escape') { setOtwarte(false); pole.current?.blur(); }
        }}
        title={wybrana?.tytul ?? wybrana?.etykieta}
        className={`pole w-full px-1.5 py-1 pr-5 text-xs ${wybrana?.stan === 'blad' ? 'border-rose-400 bg-rose-50' : wybrana?.stan === 'uwaga' ? 'border-orange-400 bg-orange-50' : ''}`} />
      {!otwarte && wybrana?.stan && (
        <span className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-[11px]" aria-hidden>{wybrana.stan === 'blad' ? '⛔' : '🟠'}</span>
      )}
      {otwarte && poz && (
        <ul id={idListy} role="listbox" style={{ left: poz.left, top: poz.top, transform: poz.dol ? undefined : 'translateY(-100%)' }}
          className={`fixed z-50 max-h-72 ${szerokosc} overflow-auto rounded-md border border-zinc-200 bg-white py-1 text-xs shadow-lg`}
          onMouseDown={(e) => e.preventDefault() /* zostaw fokus w polu do czasu wyboru */}>
          <li role="option" aria-selected={akt === 0} onClick={() => wybor(null)}
            className={`cursor-pointer px-2 py-1.5 text-zinc-500 ${akt === 0 ? 'bg-zinc-100' : 'hover:bg-zinc-50'}`}>{pusta}</li>
          {lista.map((x, i) => (
            <li key={x.id} role="option" aria-selected={akt === i + 1} onClick={() => wybor(x.id)} onMouseEnter={() => setAkt(i + 1)} title={x.tytul}
              className={`flex cursor-pointer items-center px-2 py-1.5 ${akt === i + 1 ? 'bg-marka/10' : ''} ${x.id === value ? 'font-semibold' : ''} ${x.ranga >= 3 ? 'text-zinc-400' : ''}`}>
              <span className="truncate">{x.etykieta}</span>{x.znaczki}
            </li>
          ))}
          {!lista.length && <li className="px-2 py-1.5 text-zinc-500">Nic nie znaleziono.</li>}
        </ul>
      )}
    </div>
  );
}

export const Znaczek = ({ kolor, children, tytul }: { kolor: 'czerwony' | 'zolty' | 'pomaranczowy'; children: ReactNode; tytul?: string }) => (
  <span title={tytul} className={`ml-1 shrink-0 rounded px-1 text-[10px] font-semibold ${kolor === 'czerwony' ? 'bg-rose-100 text-rose-800' : kolor === 'zolty' ? 'bg-amber-100 text-amber-800' : 'bg-orange-100 text-orange-800'}`}>{children}</span>
);

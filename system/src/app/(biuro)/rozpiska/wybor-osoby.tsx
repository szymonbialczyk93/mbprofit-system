'use client';
import { useMemo } from 'react';
import type { OsobaInfo, NieobInfo, PojazdInfo } from '@/lib/rozpiska-walidacja';
import { slowaDoSzukania } from '@/lib/szukaj';
import { Wybieracz, Znaczek, type Pozycja } from './wybieracz';

/** Gdzie osoba / auto jest już wpisane: id → wiersze (klucz + opis, np. „S 12”) */
export type GdzieOsoba = Map<string, { klucz: string; opis: string }[]>;

const opisy = (g: { opis: string }[]) => g.map((x) => x.opis).join(', ');

/**
 * Wybór osoby w rozpisce z wyszukiwaniem (zamiast listy 80+ nazwisk).
 * Na liście: wolni najpierw; 🟠 = już w rozpisce (w innym wierszu), ⛔ = nieobecny.
 */
export function WyborOsoby({ kluczWiersza, value, onChange, label, osoby, nieob, gdzie }: {
  kluczWiersza: string; value: string | null; onChange: (v: string | null) => void; label: string;
  osoby: OsobaInfo[]; nieob: NieobInfo; gdzie: GdzieOsoba;
}) {
  const slowa = useMemo(() => new Map(osoby.map((o) => [o.id, slowaDoSzukania(o.etykieta)])), [osoby]);
  const pozycje: Pozycja[] = osoby.map((o) => {
    const n = nieob[o.id];
    const blokuje = !!n && (n.status === 'zatwierdzony' || n.typ === 'L4' || n.typ === 'X');
    const inne = (gdzie.get(o.id) ?? []).filter((g) => g.klucz !== kluczWiersza);
    return {
      id: o.id, etykieta: o.etykieta, slowa: slowa.get(o.id) ?? [],
      ranga: blokuje ? 3 : inne.length ? 2 : n ? 1 : 0,
      stan: blokuje ? 'blad' : inne.length ? 'uwaga' : null,
      tytul: [o.etykieta, n && `nieobecny: ${n.typ}${n.status === 'wniosek' ? ' (wniosek)' : ''}`, inne.length && `już w rozpisce: ${opisy(inne)}`].filter(Boolean).join(' · '),
      znaczki: <>
        {n && <Znaczek kolor={blokuje ? 'czerwony' : 'zolty'}>{blokuje ? `⛔ ${n.typ}` : `wniosek ${n.typ}`}</Znaczek>}
        {inne.length > 0 && <Znaczek kolor="pomaranczowy" tytul={`Już w rozpisce: ${opisy(inne)}`}>🟠 {opisy(inne)}</Znaczek>}
      </>,
    };
  });
  return <Wybieracz value={value} onChange={onChange} label={label} pozycje={pozycje} podpowiedz="szukaj: nazwisko, imię, ksywka" pusta="— nikt (wyczyść)" />;
}

const NIEDOSTEPNE: Record<string, string> = { serwis: 'w serwisie', nieczynny: 'nieczynne', do_rejestracji: 'niezarejestrowane', do_odbioru: 'nieodebrane', prywatny: 'prywatne' };
const plusDni = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/**
 * Wybór auta w rozpisce z wyszukiwaniem po numerze rejestracyjnym (ze spacją lub bez), marce, modelu.
 * ⛔ = niedostępne (serwis, pilna usterka, nieważne badanie / OC); 🟠 = już w innym wierszu; żółte = ostrzeżenia.
 */
export function WyborAuta({ kluczWiersza, value, onChange, pojazdy, gdzie, data }: {
  kluczWiersza: string; value: string | null; onChange: (v: string | null) => void;
  pojazdy: PojazdInfo[]; gdzie: GdzieOsoba; data: string;
}) {
  const slowa = useMemo(() => new Map(pojazdy.map((p) => [p.id, slowaDoSzukania(`${p.nrRej} ${p.nrRej.replace(/\s+/g, '')} ${p.opis}`)])), [pojazdy]);
  const pozycje: Pozycja[] = pojazdy.map((p) => {
    const bledy = [
      NIEDOSTEPNE[p.status], p.usterkaPilna && 'pilna usterka',
      p.dataBadania && p.dataBadania < data && 'badanie nieważne', p.dataOc && p.dataOc < data && 'OC nieważne',
    ].filter(Boolean) as string[];
    const uwagi = [
      p.dataBadania && p.dataBadania >= data && p.dataBadania <= plusDni(data, 7) && 'badanie kończy się',
      p.dataOc && p.dataOc >= data && p.dataOc <= plusDni(data, 7) && 'OC kończy się',
      p.przegladyPo?.length && 'przegląd po terminie', p.brakEtoll && 'brak e-TOLL',
    ].filter(Boolean) as string[];
    const inne = (gdzie.get(p.id) ?? []).filter((g) => g.klucz !== kluczWiersza);
    return {
      id: p.id, etykieta: `${p.nrRej} · ${p.opis}`, slowa: slowa.get(p.id) ?? [],
      ranga: bledy.length ? 3 : inne.length ? 2 : uwagi.length ? 1 : 0,
      stan: bledy.length ? 'blad' : inne.length ? 'uwaga' : null,
      tytul: [`${p.nrRej} · ${p.opis}`, ...bledy, ...uwagi, inne.length && `już w rozpisce: ${opisy(inne)}`].filter(Boolean).join(' · '),
      znaczki: <>
        {bledy.length > 0 && <Znaczek kolor="czerwony">⛔ {bledy.join(', ')}</Znaczek>}
        {inne.length > 0 && <Znaczek kolor="pomaranczowy" tytul={`Już w rozpisce: ${opisy(inne)}`}>🟠 {opisy(inne)}</Znaczek>}
        {uwagi.length > 0 && <Znaczek kolor="zolty">{uwagi.join(', ')}</Znaczek>}
      </>,
    };
  });
  return <Wybieracz value={value} onChange={onChange} label="Auto" pozycje={pozycje} podpowiedz="szukaj: nr rej., marka, model" pusta="— bez auta (wyczyść)" szerokosc="w-[22rem]" />;
}

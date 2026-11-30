// Walidacja rozpiski — czysta funkcja, używana w edytorze (na żywo) i na serwerze przy publikacji.
import { nazwaDokumentu } from './dokumenty-kierowcow';

export type Wiersz = {
  klucz: string; sekcja: string; nazwa: string; pojazdId: string | null; kierowcaId: string | null;
  pomocnicy: (string | null)[]; uwagi: string;
};
export type OsobaInfo = { id: string; etykieta: string; stanowisko: string; dokumenty?: { typ: string; dataDo: string }[] };
export type PojazdInfo = { id: string; nrRej: string; opis: string; status: string; dataBadania: string | null; dataOc: string | null; usterkaPilna?: string; przegladyPo?: string[]; brakEtoll?: boolean };
export type NieobInfo = Record<string, { typ: string; status: string; od: string; do: string }>;
export type Problem = { poziom: 'blad' | 'ostrzezenie'; klucz?: string; tekst: string };

const NIEDOSTEPNE_AUTA: Record<string, string> = { serwis: 'w serwisie', nieczynny: 'nieczynne', sprzedany: 'sprzedane', wycofany: 'wycofane', do_rejestracji: 'niezarejestrowane', do_odbioru: 'nieodebrane', prywatny: 'prywatne' };
const plusDni = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

export function osobyWiersza(w: Wiersz): string[] {
  return [w.kierowcaId, ...w.pomocnicy].filter((x): x is string => !!x);
}

/** `bezAuta` — kody sekcji, w których kierowca bez auta nie jest problemem (domyślnie Baza, Inne) */
export function waliduj(data: string, wiersze: Wiersz[], osoby: Map<string, OsobaInfo>, pojazdy: Map<string, PojazdInfo>, nieob: NieobInfo, bezAuta: string[] = ['B', 'I']) {
  const problemy: Problem[] = [];
  const gdzieOsoba = new Map<string, string[]>();
  const gdzieAuto = new Map<string, string[]>();
  const opisWiersza = (w: Wiersz) => [w.sekcja, w.nazwa].filter(Boolean).join(' ');

  for (const w of wiersze) {
    for (const id of osobyWiersza(w)) gdzieOsoba.set(id, [...(gdzieOsoba.get(id) ?? []), w.klucz]);
    if (w.pojazdId) gdzieAuto.set(w.pojazdId, [...(gdzieAuto.get(w.pojazdId) ?? []), w.klucz]);

    for (const id of osobyWiersza(w)) {
      const n = nieob[id];
      const kto = osoby.get(id)?.etykieta ?? id;
      if (!osoby.has(id)) problemy.push({ poziom: 'blad', klucz: w.klucz, tekst: `${id}: pracownik nieaktywny lub nie istnieje` });
      if (!n) continue;
      if (n.status === 'zatwierdzony' || n.typ === 'L4' || n.typ === 'X') problemy.push({ poziom: 'blad', klucz: w.klucz, tekst: `${kto}: nieobecny (${n.typ}, ${n.od} – ${n.do})` });
      else problemy.push({ poziom: 'ostrzezenie', klucz: w.klucz, tekst: `${kto}: złożył wniosek ${n.typ} na ten dzień (niezatwierdzony)` });
    }
    // dokumenty kierowcy prowadzącego auto (pomocników nie dotyczy)
    if (w.kierowcaId && w.pojazdId) {
      const o = osoby.get(w.kierowcaId);
      for (const d of o?.dokumenty ?? []) {
        if (d.dataDo < data) problemy.push({ poziom: 'blad', klucz: w.klucz, tekst: `${o!.etykieta}: ${nazwaDokumentu(d.typ).toLowerCase()} nieważne od ${d.dataDo}` });
        else if (d.dataDo <= plusDni(data, 14)) problemy.push({ poziom: 'ostrzezenie', klucz: w.klucz, tekst: `${o!.etykieta}: ${nazwaDokumentu(d.typ).toLowerCase()} kończy się ${d.dataDo}` });
      }
    }
    if (w.kierowcaId && osoby.get(w.kierowcaId)?.stanowisko === 'Ładowacz') {
      problemy.push({ poziom: 'ostrzezenie', klucz: w.klucz, tekst: `${osoby.get(w.kierowcaId)!.etykieta} wpisany jako kierowca, a na liście kadrowej jest ładowaczem` });
    }
    if (w.pojazdId) {
      const p = pojazdy.get(w.pojazdId);
      if (!p) problemy.push({ poziom: 'blad', klucz: w.klucz, tekst: `${w.pojazdId}: pojazd niedostępny lub nie istnieje` });
      if (p) {
        if (NIEDOSTEPNE_AUTA[p.status]) problemy.push({ poziom: 'blad', klucz: w.klucz, tekst: `${p.nrRej}: auto ${NIEDOSTEPNE_AUTA[p.status]}` });
        if (p.usterkaPilna) problemy.push({ poziom: 'blad', klucz: w.klucz, tekst: `${p.nrRej}: pilna usterka — ${p.usterkaPilna}` });
        if (p.przegladyPo?.length) problemy.push({ poziom: 'ostrzezenie', klucz: w.klucz, tekst: `${p.nrRej}: przegląd po terminie — ${p.przegladyPo.join(', ')}` });
        if (p.brakEtoll) problemy.push({ poziom: 'ostrzezenie', klucz: w.klucz, tekst: `${p.nrRej}: brak przypisanego e-TOLL (DMC > 3,5 t)` });
        if (p.dataBadania && p.dataBadania < data) problemy.push({ poziom: 'blad', klucz: w.klucz, tekst: `${p.nrRej}: badanie techniczne nieważne od ${p.dataBadania}` });
        else if (p.dataBadania && p.dataBadania <= plusDni(data, 7)) problemy.push({ poziom: 'ostrzezenie', klucz: w.klucz, tekst: `${p.nrRej}: badanie techniczne kończy się ${p.dataBadania}` });
        if (p.dataOc && p.dataOc < data) problemy.push({ poziom: 'blad', klucz: w.klucz, tekst: `${p.nrRej}: OC nieważne od ${p.dataOc}` });
        else if (p.dataOc && p.dataOc <= plusDni(data, 7)) problemy.push({ poziom: 'ostrzezenie', klucz: w.klucz, tekst: `${p.nrRej}: OC kończy się ${p.dataOc}` });
      }
      if (!w.kierowcaId) problemy.push({ poziom: 'ostrzezenie', klucz: w.klucz, tekst: `${opisWiersza(w)}: auto bez kierowcy` });
    } else if (w.kierowcaId && !bezAuta.includes(w.sekcja)) {
      problemy.push({ poziom: 'ostrzezenie', klucz: w.klucz, tekst: `${opisWiersza(w)}: kierowca bez auta` });
    }
  }
  for (const [id, gdzie] of gdzieOsoba) if (gdzie.length > 1) {
    for (const k of gdzie) problemy.push({ poziom: 'blad', klucz: k, tekst: `${osoby.get(id)?.etykieta ?? id} wpisany ${gdzie.length}×` });
  }
  for (const [id, gdzie] of gdzieAuto) if (gdzie.length > 1) {
    for (const k of gdzie) problemy.push({ poziom: 'ostrzezenie', klucz: k, tekst: `${pojazdy.get(id)?.nrRej ?? id} w ${gdzie.length} wierszach (zmiany?)` });
  }
  const przypisani = new Set(gdzieOsoba.keys());
  return { problemy, przypisani };
}

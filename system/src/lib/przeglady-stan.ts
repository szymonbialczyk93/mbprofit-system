// Plan przeglądów okresowych — czyste funkcje (bez bazy), używane na serwerze, w panelu serwisu i w testach.

export const TYPY_PRZEGLADOW = [
  { kod: 'olej_silnik', nazwa: 'Olej silnikowy', podpowiedz: 'np. 30 000 km / 12 mies.' },
  { kod: 'olej_hydraulika', nazwa: 'Olej hydrauliczny (zabudowa)', podpowiedz: 'np. 2 000 mtg lub 12 mies. — zwykle sam czas' },
  { kod: 'olej_skrzynia', nazwa: 'Olej w skrzyni biegów', podpowiedz: 'np. 120 000 km / 24 mies.' },
  { kod: 'olej_dyferencjal', nazwa: 'Olej w dyferencjale (moście)', podpowiedz: 'np. 120 000 km / 24 mies.' },
] as const;
export type TypPrzegladu = (typeof TYPY_PRZEGLADOW)[number]['kod'];
export const nazwaPrzegladu = (k: string) => TYPY_PRZEGLADOW.find((t) => t.kod === k)?.nazwa ?? k;

/** Czynności zapisane w naprawie („olej_silnik,olej_skrzynia”) */
export const czynnosciZTekstu = (v: string) => v.split(',').map((x) => x.trim()).filter((x) => TYPY_PRZEGLADOW.some((t) => t.kod === x));

export type Ostatnia = { data: string; km: number | null; zrodlo: 'naprawa' | 'start' };
export type StanPrzegladu = {
  kod: 'po' | 'wkrotce' | 'ok' | 'brak';
  tekst: string;
  nastepnaData: string | null;
  nastepneKm: number | null;
  dniDo: number | null;
  kmDo: number | null;
};

const DZIEN = 864e5;
const dodajMiesiace = (iso: string, m: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  const dzien = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + m);
  d.setUTCDate(Math.min(dzien, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.toISOString().slice(0, 10);
};
const km = (n: number) => `${Math.abs(n).toLocaleString('pl-PL')} km`;

/**
 * Stan przeglądu: należny, gdy minie czas LUB przebieg (który pierwszy).
 * „Wkrótce” = do 30 dni albo do 10% interwału km (min. 1000 km).
 * Przebieg liczony od ostatniego znanego stanu licznika auta.
 */
export function stanPrzegladu(
  p: { interwalKm: number | null; interwalMies: number | null },
  ostatnia: Ostatnia | null,
  przebiegAuta: number | null,
  dzis: string,
): StanPrzegladu | null {
  if (!p.interwalKm && !p.interwalMies) return null;
  if (!ostatnia) return { kod: 'brak', tekst: 'brak danych o ostatniej wymianie', nastepnaData: null, nastepneKm: null, dniDo: null, kmDo: null };
  const nastepnaData = p.interwalMies ? dodajMiesiace(ostatnia.data, p.interwalMies) : null;
  const dniDo = nastepnaData ? Math.round((Date.parse(nastepnaData) - Date.parse(dzis)) / DZIEN) : null;
  const nastepneKm = p.interwalKm && ostatnia.km !== null ? ostatnia.km + p.interwalKm : null;
  const kmDo = nastepneKm !== null && przebiegAuta !== null ? nastepneKm - przebiegAuta : null;
  const progKm = p.interwalKm ? Math.max(1000, Math.round(p.interwalKm * 0.1)) : 0;
  const czesci: string[] = [];
  if (dniDo !== null) czesci.push(dniDo < 0 ? `${-dniDo} dni po terminie` : dniDo === 0 ? 'dziś' : `za ${dniDo} dni`);
  if (kmDo !== null) czesci.push(kmDo < 0 ? `przekroczono o ${km(kmDo)}` : `za ${km(kmDo)}`);
  else if (p.interwalKm) czesci.push(ostatnia.km === null ? 'brak przebiegu przy ostatniej wymianie' : 'brak aktualnego przebiegu');
  const po = (dniDo !== null && dniDo < 0) || (kmDo !== null && kmDo < 0);
  const wkrotce = !po && ((dniDo !== null && dniDo <= 30) || (kmDo !== null && kmDo <= progKm));
  return { kod: po ? 'po' : wkrotce ? 'wkrotce' : 'ok', tekst: czesci.join(' · '), nastepnaData, nastepneKm, dniDo, kmDo };
}

/** Ostatnia wymiana: późniejsza z (wpis w historii napraw z tą czynnością, punkt startowy wpisany ręcznie) */
export function ostatniaWymiana(
  typ: string,
  naprawy: { data: string; przebieg: number | null; czynnosci: string }[],
  baza: { bazaData: string | null; bazaKm: number | null } | null,
): Ostatnia | null {
  let wynik: Ostatnia | null = baza?.bazaData ? { data: baza.bazaData, km: baza.bazaKm, zrodlo: 'start' } : null;
  for (const n of naprawy) {
    if (!czynnosciZTekstu(n.czynnosci).includes(typ as TypPrzegladu)) continue;
    if (!wynik || n.data > wynik.data || (n.data === wynik.data && wynik.zrodlo === 'start')) wynik = { data: n.data, km: n.przebieg, zrodlo: 'naprawa' };
  }
  return wynik;
}

export const KOLOR_STANU: Record<StanPrzegladu['kod'], string> = {
  po: 'text-rose-700 font-semibold', wkrotce: 'text-amber-700 font-medium', ok: 'text-zinc-600', brak: 'text-zinc-400',
};

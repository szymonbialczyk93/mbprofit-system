// Wspólne definicje słownikowe zgłoszeń (używane przez aplikację i skrypt importu)

export const STATUSY = [
  { kod: 'nowe', nazwa: 'Nowe', kolor: 'bg-sky-100 text-sky-800' },
  { kod: 'przekazane', nazwa: 'Przekazane', kolor: 'bg-amber-100 text-amber-800' },
  { kod: 'w_realizacji', nazwa: 'W realizacji', kolor: 'bg-violet-100 text-violet-800' },
  { kod: 'zrealizowane', nazwa: 'Zrealizowane', kolor: 'bg-emerald-100 text-emerald-800' },
  { kod: 'niezrealizowane', nazwa: 'Niezrealizowane', kolor: 'bg-rose-100 text-rose-800' },
  { kod: 'zamkniete', nazwa: 'Zamknięte', kolor: 'bg-zinc-200 text-zinc-700' },
] as const;
export type StatusKod = (typeof STATUSY)[number]['kod'];
export const OTWARTE: StatusKod[] = ['nowe', 'przekazane', 'w_realizacji'];
export const statusInfo = (kod: string) => STATUSY.find((s) => s.kod === kod) ?? { kod, nazwa: kod, kolor: 'bg-zinc-100 text-zinc-700' };

export const ODBIORCY = [
  { kod: 'wewnetrzny', nazwa: 'Nasz kierowca (MBPROFIT)' },
  { kod: 'mpo', nazwa: 'Brygada MPO' },
  { kod: 'inny', nazwa: 'Inny odbiorca (BOK, dział MPO…)' },
] as const;

/** Automatyczna kategoria na podstawie opisu (propozycja — dyspozytor może zmienić) */
const REGULY: [string, RegExp][] = [
  ['dodatkowy_odbior', /dodatkow/], ['uszkodzony_pojemnik', /uszkodz|zniszcz/], ['mycie_pojemnikow', /myci/],
  ['harmonogram', /harmonogram|termin/], ['balagan', /balagan|rozsyp/],
  ['brak_odbioru_segregacja', /segreg|zestaw/], ['brak_odbioru_bio', /\bbio/], ['brak_odbioru_zmieszane', /zmiesz/],
  ['brak_odbioru_papier', /papier/], ['brak_odbioru_tworzywa', /tworzyw|plastik|metal/], ['brak_odbioru_szklo', /szkl/],
  ['worki', /work/],
];
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/gi, 'l').toLowerCase();
export function zgadnijKategorie(opis: string): string {
  const o = fold(opis ?? '');
  return REGULY.find(([, re]) => re.test(o))?.[0] ?? (o.trim() ? 'inne' : '');
}

export const nrZgloszenia = (z: { rok: number; nr: number }) => `${z.nr}/${z.rok}`;

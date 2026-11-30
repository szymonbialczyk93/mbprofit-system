// Wyszukiwanie osób po kilku literach: bez polskich znaków, każde wpisane słowo = początek któregoś słowa etykiety.

/** Małe litery bez polskich znaków („Łukasz” → „lukasz”) */
export const bezOgonkow = (s: string) => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Słowa etykiety do wyszukiwania („Białczyk Szymon (BIAŁY)” → [bialczyk, szymon, bialy]) */
export const slowaDoSzukania = (etykieta: string) => bezOgonkow(etykieta).split(/[\s()—·,-]+/).filter(Boolean);

/** Czy etykieta (jej słowa) pasuje do wpisanej frazy, np. „bia sz” → Białczyk Szymon */
export function pasuje(slowa: string[], fraza: string) {
  const czesci = bezOgonkow(fraza).split(/\s+/).filter(Boolean);
  return czesci.every((f) => slowa.some((s) => s.startsWith(f)));
}

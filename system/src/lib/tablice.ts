/** Klucz tablicy rejestracyjnej do porównań: „kr 7lf07”, „KR7LF07”, „KR-7LF07” → „KR7LF07” */
export const kluczTablicy = (v: string) => (v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Terminy dokumentów kierowców — czyste definicje (serwer, rozpiska w przeglądarce, testy).

export const TYPY_DOKUMENTOW = [
  { kod: 'PRAWO_JAZDY', nazwa: 'Prawo jazdy (ważność dokumentu)', krotko: 'Prawo jazdy', blokuje: true },
  { kod: 'BADANIA_LEK', nazwa: 'Badania lekarskie kierowcy', krotko: 'Badania lek.', blokuje: true },
  { kod: 'BADANIA_PSYCH', nazwa: 'Badania psychotechniczne', krotko: 'Psychotechnika', blokuje: true },
  { kod: 'KWALIFIKACJA', nazwa: 'Kwalifikacja zawodowa (kod 95)', krotko: 'Kod 95', blokuje: true },
  { kod: 'KARTA_KIEROWCY', nazwa: 'Karta kierowcy (tachograf)', krotko: 'Karta kierowcy', blokuje: true },
  { kod: 'BHP', nazwa: 'Szkolenie BHP', krotko: 'BHP', blokuje: false },
  { kod: 'INNE', nazwa: 'Inny dokument', krotko: 'Inne', blokuje: false },
] as const;
export const nazwaDokumentu = (k: string) => TYPY_DOKUMENTOW.find((t) => t.kod === k)?.nazwa ?? k;
export const DOKUMENTY_BLOKUJACE: string[] = TYPY_DOKUMENTOW.filter((t) => t.blokuje).map((t) => t.kod);

/** e-TOLL: obowiązek dla pojazdów o DMC > 3,5 t (oraz autobusów) */
export const TYPY_ETOLL = [
  { kod: 'obu', nazwa: 'Urządzenie OBU / lokalizator' },
  { kod: 'aplikacja', nazwa: 'Aplikacja mobilna e-TOLL PL' },
  { kod: 'zsl', nazwa: 'Zewnętrzny system lokalizacji (ZSL)' },
  { kod: 'zwolniony', nazwa: 'Nie dotyczy / zwolniony' },
];
export const nazwaEtoll = (k: string) => TYPY_ETOLL.find((t) => t.kod === k)?.nazwa ?? '';

/** DMC z pola tekstowego („18 000”, „18t”, „3500 kg”) w kilogramach */
export function dmcKg(dmc: string): number | null {
  const t = dmc.toLowerCase().replace(/\s/g, '').replace(',', '.');
  const n = parseFloat(t);
  if (!Number.isFinite(n) || n <= 0) return null;
  return /t$/.test(t) || n < 100 ? Math.round(n * 1000) : Math.round(n);
}

/** Czy pojazd wymaga e-TOLL: tak (DMC > 3,5 t), nie, albo nie wiadomo (ciężarowy bez wpisanego DMC) */
export function wymagaEtoll(p: { dmc: string; rodzaj: string }): 'tak' | 'nie' | 'sprawdz' {
  const kg = dmcKg(p.dmc);
  if (kg !== null) return kg > 3500 ? 'tak' : 'nie';
  return /CIĘŻAROWY|SPECJALNY|CIĄGNIK SIODŁOWY/i.test(p.rodzaj) ? 'sprawdz' : 'nie';
}

/** Brak e-TOLL tam, gdzie jest wymagany — opis problemu albo null */
export function problemEtoll(p: { dmc: string; rodzaj: string; etollTyp: string }): string | null {
  if (p.etollTyp) return null;
  const w = wymagaEtoll(p);
  return w === 'tak' ? 'brak przypisanego e-TOLL (DMC > 3,5 t)' : w === 'sprawdz' ? 'e-TOLL: uzupełnij DMC albo sposób rozliczania' : null;
}

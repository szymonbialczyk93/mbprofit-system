import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stanPrzegladu, ostatniaWymiana } from './przeglady-stan';
import { dmcKg, wymagaEtoll, problemEtoll } from './dokumenty-kierowcow';

const dzis = '2026-12-01';

test('przegląd: brak interwału = brak planu, brak historii = „brak”', () => {
  assert.equal(stanPrzegladu({ interwalKm: null, interwalMies: null }, null, 1000, dzis), null);
  assert.equal(stanPrzegladu({ interwalKm: 30000, interwalMies: 12 }, null, 1000, dzis)?.kod, 'brak');
});

test('przegląd: należny po czasie albo po kilometrach — który pierwszy', () => {
  const plan = { interwalKm: 30000, interwalMies: 12 };
  // czas minął, km nie
  assert.equal(stanPrzegladu(plan, { data: '2025-11-15', km: 100000, zrodlo: 'naprawa' }, 110000, dzis)?.kod, 'po');
  // km przekroczone, czas nie
  const s = stanPrzegladu(plan, { data: '2026-10-01', km: 100000, zrodlo: 'naprawa' }, 131000, dzis)!;
  assert.equal(s.kod, 'po');
  assert.equal(s.kmDo, -1000);
  assert.match(s.tekst, /przekroczono o 1/);
  // oba daleko
  assert.equal(stanPrzegladu(plan, { data: '2026-10-01', km: 100000, zrodlo: 'naprawa' }, 105000, dzis)?.kod, 'ok');
});

test('przegląd: „wkrótce” przy 30 dniach albo 10% interwału km', () => {
  const plan = { interwalKm: 30000, interwalMies: 12 };
  assert.equal(stanPrzegladu(plan, { data: '2025-12-20', km: 100000, zrodlo: 'naprawa' }, 101000, dzis)?.kod, 'wkrotce');
  assert.equal(stanPrzegladu(plan, { data: '2026-10-01', km: 100000, zrodlo: 'naprawa' }, 127500, dzis)?.kod, 'wkrotce');
  // tylko czas (olej hydrauliczny)
  const h = stanPrzegladu({ interwalKm: null, interwalMies: 12 }, { data: '2026-01-31', km: null, zrodlo: 'start' }, null, dzis)!;
  assert.equal(h.nastepnaData, '2027-01-31');
  assert.equal(h.kod, 'ok');
});

test('przegląd: miesiące na końcu miesiąca', () => {
  const s = stanPrzegladu({ interwalKm: null, interwalMies: 1 }, { data: '2026-01-31', km: null, zrodlo: 'start' }, null, dzis)!;
  assert.equal(s.nastepnaData, '2026-02-28');
});

test('ostatnia wymiana: późniejsza z wpisu w historii i punktu startowego', () => {
  const wpisy = [
    { data: '2026-03-01', przebieg: 120000, czynnosci: 'olej_silnik,olej_skrzynia' },
    { data: '2026-06-01', przebieg: 140000, czynnosci: 'olej_skrzynia' },
  ];
  assert.deepEqual(ostatniaWymiana('olej_silnik', wpisy, { bazaData: '2025-12-01', bazaKm: 110000 }), { data: '2026-03-01', km: 120000, zrodlo: 'naprawa' });
  assert.deepEqual(ostatniaWymiana('olej_dyferencjal', wpisy, { bazaData: '2025-12-01', bazaKm: 110000 }), { data: '2025-12-01', km: 110000, zrodlo: 'start' });
  assert.equal(ostatniaWymiana('olej_hydraulika', wpisy, null), null);
});

test('e-TOLL: DMC i obowiązek', () => {
  assert.equal(dmcKg('18 000'), 18000);
  assert.equal(dmcKg('3,5t'), 3500);
  assert.equal(dmcKg('26'), 26000);
  assert.equal(dmcKg(''), null);
  assert.equal(wymagaEtoll({ dmc: '18000', rodzaj: 'CIĘŻAROWY' }), 'tak');
  assert.equal(wymagaEtoll({ dmc: '3500', rodzaj: 'CIĘŻAROWY' }), 'nie');
  assert.equal(wymagaEtoll({ dmc: '', rodzaj: 'CIĘŻAROWY' }), 'sprawdz');
  assert.equal(wymagaEtoll({ dmc: '', rodzaj: 'OSOBOWY' }), 'nie');
  assert.equal(problemEtoll({ dmc: '18000', rodzaj: 'CIĘŻAROWY', etollTyp: 'obu' }), null);
  assert.match(problemEtoll({ dmc: '18000', rodzaj: 'CIĘŻAROWY', etollTyp: '' })!, /brak przypisanego/);
});

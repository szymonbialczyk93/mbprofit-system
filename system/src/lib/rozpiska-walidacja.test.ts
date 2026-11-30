import assert from 'node:assert/strict';
import test from 'node:test';
import { waliduj, type Wiersz, type OsobaInfo, type PojazdInfo, type NieobInfo } from './rozpiska-walidacja';

const data = '2026-11-30';
const osoba: OsobaInfo = { id: 'P001', etykieta: 'Test worker', stanowisko: 'Kierowca' };
const auto: PojazdInfo = { id: 'V001', nrRej: 'TEST', opis: '', status: 'aktywny', dataBadania: '2027-11-30', dataOc: '2027-11-30' };
const osoby = new Map([[osoba.id, osoba]]);
const pojazdy = new Map([[auto.id, auto]]);
const wiersz = (pola: Partial<Wiersz> = {}): Wiersz => ({
  klucz: 'w1', sekcja: 'P', nazwa: 'Route', pojazdId: auto.id, kierowcaId: osoba.id, pomocnicy: [null, null, null], uwagi: '', ...pola,
});

test('a valid schedule has no errors', () => {
  assert.deepEqual(waliduj(data, [wiersz()], osoby, pojazdy, {}).problemy, []);
});

test('an inactive or missing worker is an error', () => {
  const { problemy } = waliduj(data, [wiersz({ kierowcaId: 'P002' })], osoby, pojazdy, {});
  assert.ok(problemy.some((p) => p.poziom === 'blad' && p.tekst.includes('pracownik nieaktywny')));
});

test('an inactive or missing helper is an error', () => {
  const { problemy } = waliduj(data, [wiersz({ pomocnicy: ['P002', null, null] })], osoby, pojazdy, {});
  assert.ok(problemy.some((p) => p.poziom === 'blad' && p.tekst.startsWith('P002:')));
});

test('a missing vehicle is an error', () => {
  const { problemy } = waliduj(data, [wiersz({ pojazdId: 'V002' })], osoby, pojazdy, {});
  assert.ok(problemy.some((p) => p.poziom === 'blad' && p.tekst.includes('pojazd niedostępny')));
});

test('a vehicle in service is an error', () => {
  const auta = new Map([[auto.id, { ...auto, status: 'serwis' }]]);
  const { problemy } = waliduj(data, [wiersz()], osoby, auta, {});
  assert.ok(problemy.some((p) => p.poziom === 'blad' && p.tekst.includes('w serwisie')));
});

test('an urgent vehicle defect is an error', () => {
  const auta = new Map([[auto.id, { ...auto, usterkaPilna: 'Test defect' }]]);
  const { problemy } = waliduj(data, [wiersz()], osoby, auta, {});
  assert.ok(problemy.some((p) => p.poziom === 'blad' && p.tekst.includes('pilna usterka')));
});

test('expired inspection and insurance are errors', () => {
  const auta = new Map([[auto.id, { ...auto, dataBadania: '2026-11-29', dataOc: '2026-11-29' }]]);
  const { problemy } = waliduj(data, [wiersz()], osoby, auta, {});
  assert.ok(problemy.some((p) => p.poziom === 'blad' && p.tekst.includes('badanie techniczne nieważne')));
  assert.ok(problemy.some((p) => p.poziom === 'blad' && p.tekst.includes('OC nieważne')));
});

test('an approved absence is an error', () => {
  const nieob: NieobInfo = { P001: { typ: 'U', status: 'zatwierdzony', od: data, do: data } };
  const { problemy } = waliduj(data, [wiersz()], osoby, pojazdy, nieob);
  assert.ok(problemy.some((p) => p.poziom === 'blad' && p.tekst.includes('nieobecny')));
});

test('duplicate worker assignments are errors', () => {
  const { problemy } = waliduj(data, [wiersz(), wiersz({ klucz: 'w2' })], osoby, pojazdy, {});
  assert.equal(problemy.filter((p) => p.poziom === 'blad' && p.tekst.includes('wpisany 2×')).length, 2);
});

test('warnings do not become publication errors', () => {
  const nieob: NieobInfo = { P001: { typ: 'U', status: 'wniosek', od: data, do: data } };
  const auta = new Map([[auto.id, { ...auto, dataBadania: '2026-12-02' }]]);
  const { problemy } = waliduj(data, [wiersz()], osoby, auta, nieob);
  assert.ok(problemy.length > 0);
  assert.ok(problemy.every((p) => p.poziom === 'ostrzezenie'));
});

test('driver with an expired licence or medical exam is blocked, soon-expiring is a warning', () => {
  const kierowca: OsobaInfo = { ...osoba, dokumenty: [{ typ: 'BADANIA_LEK', dataDo: '2026-11-29' }, { typ: 'KWALIFIKACJA', dataDo: '2026-12-05' }] };
  const { problemy } = waliduj(data, [wiersz()], new Map([[kierowca.id, kierowca]]), pojazdy, {});
  assert.ok(problemy.some((p) => p.poziom === 'blad' && p.tekst.includes('badania lekarskie')));
  assert.ok(problemy.some((p) => p.poziom === 'ostrzezenie' && p.tekst.includes('kwalifikacja')));
  // pomocnik z przeterminowanymi dokumentami — bez błędu (nie prowadzi)
  const r = waliduj(data, [wiersz({ kierowcaId: null, pomocnicy: [kierowca.id, null, null] })], new Map([[kierowca.id, kierowca]]), pojazdy, {});
  assert.ok(!r.problemy.some((p) => p.tekst.includes('badania')));
});

test('overdue service interval and missing e-TOLL are warnings', () => {
  const a: PojazdInfo = { ...auto, przegladyPo: ['olej silnikowy'], brakEtoll: true };
  const { problemy } = waliduj(data, [wiersz()], osoby, new Map([[a.id, a]]), {});
  assert.ok(problemy.some((p) => p.poziom === 'ostrzezenie' && p.tekst.includes('przegląd po terminie')));
  assert.ok(problemy.some((p) => p.poziom === 'ostrzezenie' && p.tekst.includes('e-TOLL')));
  assert.ok(!problemy.some((p) => p.poziom === 'blad'));
});

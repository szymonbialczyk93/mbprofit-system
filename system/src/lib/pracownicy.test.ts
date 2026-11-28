import assert from 'node:assert/strict';
import test from 'node:test';
import { STATUSY_PRACOWNIKOW, statusPozwalaNaLogowanie } from './pracownicy';

test('active workers can receive driver access', () => {
  assert.equal(statusPozwalaNaLogowanie('aktywny'), true);
  assert.equal(statusPozwalaNaLogowanie('do_wyjasnienia'), true);
});

test('dismissed and deregistered workers cannot log in', () => {
  assert.equal(statusPozwalaNaLogowanie('zwolniony'), false);
  assert.equal(statusPozwalaNaLogowanie('wyrejestrowany'), false);
});

test('unknown worker statuses do not grant access', () => {
  assert.equal(statusPozwalaNaLogowanie(''), false);
  assert.equal(statusPozwalaNaLogowanie('unknown'), false);
});

test('all editable statuses have an explicit access decision', () => {
  for (const status of STATUSY_PRACOWNIKOW) {
    assert.equal(statusPozwalaNaLogowanie(status), status === 'aktywny' || status === 'do_wyjasnienia');
  }
});

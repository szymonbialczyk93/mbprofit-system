// Szybki przegląd wartości w danych źródłowych (do projektowania słowników).
import { readFileSync } from 'node:fs';
const dir = new URL('../dane/zrodla/', import.meta.url);
const load = (f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8').replace(/^﻿/, ''));
const asArr = (x) => (Array.isArray(x) ? x : x ? [x] : []);

const count = (rows, col) => {
  const m = new Map();
  for (const r of rows) { const v = (r.cells[col] ?? '').trim(); if (v) m.set(v, (m.get(v) || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

const what = process.argv[2];
if (what === 'dziennik') {
  const rows = asArr(load('dziennik.json')['Zgłoszenia 2026']).filter((r) => r.row > 1);
  console.log('wierszy:', rows.length);
  for (const [col, name] of [['C', 'dyspozytor'], ['D', 'zgłaszający'], ['E', 'forma'], ['F', 'rodzaj'], ['G', 'typ deklaracji'], ['H', 'sektor'], ['P', 'zrealizowane']]) {
    const c = count(rows, col); console.log(`\n## ${name} (${c.length})`); console.log(c.slice(0, 40).map(([v, n]) => `${v}=${n}`).join(' | '));
  }
  const n = count(rows, 'N'); console.log(`\n## przekazane do (${n.length})`); console.log(n.slice(0, 150).map(([v, k]) => `${v}=${k}`).join(' | '));
  const b = count(rows, 'B'); console.log(`\n## daty: ${b.length} różnych, przykłady:`, b.slice(0, 5));
}
if (what === 'flota') {
  const d = load('flota.json');
  const rows = asArr(d['Arkusz1']).filter((r) => r.row > 1);
  console.log('pojazdów:', rows.length);
  for (const [col, name] of [['B', 'marka'], ['E', 'zadanie'], ['F', 'firma'], ['G', 'SCT'], ['I', 'kol. I'], ['J', 'rodzaj'], ['O', 'paliwo']]) {
    const c = count(rows, col); console.log(`\n## ${name} (${c.length})`); console.log(c.map(([v, n]) => `${v}=${n}`).join(' | '));
  }
  console.log('\n## kolumny nagłówka:', JSON.stringify(asArr(d['Arkusz1'])[0].cells));
  console.log('\n## Slowniki:'); for (const r of asArr(d['Slowniki']).slice(0, 30)) console.log(JSON.stringify(r.cells));
  console.log('\n## tablice:', rows.map((r) => r.cells.D).join(' ; '));
}
if (what === 'rozpiska') {
  const d = load('rozpiska.json');
  console.log('## Lista Pracowników'); for (const r of asArr(d['Lista Pracowników'])) console.log(r.row, JSON.stringify(r.cells));
  console.log('\n## Czerwiec 2026 (pierwsze wiersze)'); for (const r of asArr(d['Czerwiec 2026']).slice(0, 8)) console.log(r.row, JSON.stringify(r.cells));
}
